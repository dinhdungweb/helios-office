import {MinimumWageRegionsService,minimumWageRegionInput,regionImportAmount,regionImportStatus} from "./minimum-wage-regions.service";
const admin={account:{id:"admin",adminRole:"system_admin"}} as never;
it("preserves money precision and rejects negative, exponential and excessive fractional amounts",()=>{
 expect(minimumWageRegionInput(" QA ","9007199254740993.25").amount.toString()).toBe("9007199254740993.25");
 expect(minimumWageRegionInput("Zero","0").amount.toString()).toBe("0");
 for(const amount of ["-1","1e6","Infinity","NaN","1.001","1,000","1000000000000000000"])expect(()=>minimumWageRegionInput("QA",amount)).toThrow();
 expect(()=>minimumWageRegionInput(" ","1")).toThrow();
});
it("requires company HR management before writing shared region amounts",async()=>{
 const prisma={$transaction:jest.fn()},service=new MinimumWageRegionsService(prisma as never,{grantsFor:jest.fn().mockResolvedValue([{scope:"department"}])} as never,{} as never);
 await expect(service.create({account:{id:"manager"}} as never,[{name:"QA",amount:"1"}])).rejects.toThrow("toàn công ty");expect(prisma.$transaction).not.toHaveBeenCalled();
});
it("rejects duplicate rows in a batch before starting a transaction",async()=>{
 const prisma={$transaction:jest.fn()},service=new MinimumWageRegionsService(prisma as never,{} as never,{} as never);
 await expect(service.create(admin,[{name:" QA ",amount:"1"},{name:"QA",amount:"2"}])).rejects.toThrow("trùng");expect(prisma.$transaction).not.toHaveBeenCalled();
});
it("refuses stale catalog updates without changing an amount or auditing success",async()=>{
 const tx={$queryRaw:jest.fn(),employeeMinimumWageRegion:{findUnique:jest.fn().mockResolvedValue({id:"r",version:2}),update:jest.fn()},auditLog:{create:jest.fn()}},service=new MinimumWageRegionsService({$transaction:jest.fn(fn=>fn(tx))} as never,{} as never,{} as never);
 await expect(service.update(admin,"r",{version:1,amount:"10"})).rejects.toThrow("đã thay đổi");expect(tx.employeeMinimumWageRegion.update).not.toHaveBeenCalled();expect(tx.auditLog.create).not.toHaveBeenCalled();
});
describe("region deletion",()=>{
 const before={id:"r",name:"QA",amount:minimumWageRegionInput("QA","9007199254740993.25").amount,active:true,version:2};
 function fixture(row:unknown=before,used=0){
  const tx={$queryRaw:jest.fn(),employeeMinimumWageRegion:{findUnique:jest.fn().mockResolvedValue(row),delete:jest.fn().mockResolvedValue(before)},employee:{count:jest.fn().mockResolvedValue(used)},auditLog:{create:jest.fn()}};
  const prisma={$transaction:jest.fn(fn=>fn(tx))};
  const service=new MinimumWageRegionsService(prisma as never,{grantsFor:jest.fn().mockResolvedValue([{scope:"department"}])} as never,{contextFields:()=>({actorAccountId:"admin"})} as never);
  return {tx,prisma,service};
 }
 it("checks company management before looking up private catalog usage",async()=>{
  const {service,prisma}=fixture();await expect(service.remove({account:{id:"department-manager"}} as never,"r",2)).rejects.toThrow("toàn công ty");expect(prisma.$transaction).not.toHaveBeenCalled();
 });
 it.each([[null,2,"Không tìm thấy"],[before,1,"đã thay đổi"]])("rejects missing or stale records without deleting",async(row,version,message)=>{
  const {service,tx}=fixture(row);await expect(service.remove(admin,"r",version as number)).rejects.toThrow(message as string);expect(tx.employee.count).not.toHaveBeenCalled();expect(tx.employeeMinimumWageRegion.delete).not.toHaveBeenCalled();expect(tx.auditLog.create).not.toHaveBeenCalled();
 });
 it("retains a region assigned to an employee",async()=>{
  const {service,tx}=fixture(before,1);await expect(service.remove(admin,"r",2)).rejects.toThrow("đang gắn");expect(tx.employeeMinimumWageRegion.delete).not.toHaveBeenCalled();expect(tx.auditLog.create).not.toHaveBeenCalled();
 });
 it("locks the region and atomically audits exact money before deletion completes",async()=>{
  const {service,tx}=fixture();await expect(service.remove(admin,"r",2)).resolves.toEqual({id:"r"});
  expect(tx.$queryRaw.mock.calls[1][0].join("")).toContain("FOR UPDATE");expect(tx.employee.count).toHaveBeenCalledWith({where:{wageAssignment:{regionId:"r"}}});
  expect(tx.employeeMinimumWageRegion.delete).toHaveBeenCalledWith({where:{id:"r",version:2}});
  expect(tx.auditLog.create).toHaveBeenCalledWith({data:expect.objectContaining({action:"minimum_wage_region.delete",entityId:"r",beforeValue:{name:"QA",amount:"9007199254740993.25",active:true,version:2}})});
 });
});

describe("HR-40 region import",()=>{
 it("reads Excel amounts with thousands separators or currency and Trial status words",()=>{
  expect(["5310000","5,310,000","5.310.000","₫5,310,000","5 310 000 đ","5310000.5","5310000,25"].map(regionImportAmount)).toEqual(["5310000","5310000","5310000","5310000","5310000","5310000.5","5310000.25"]);
  for(const amount of ["","-1","abc","1.2.3,4"])expect(()=>regionImportAmount(amount)).toThrow("Số tiền");
  expect(["","Hoạt động","Không hoạt động"].map(regionImportStatus)).toEqual([true,true,false]);
  expect(()=>regionImportStatus("Tạm dừng")).toThrow("Trạng thái");
 });
 function fixture(existing:string[]=[]){
  const created:unknown[]=[],audits:{action:string;afterValue:unknown}[]=[];
  const tx={$queryRaw:jest.fn(),employeeMinimumWageRegion:{findMany:jest.fn().mockResolvedValue(existing.map(name=>({name}))),create:jest.fn(async({data})=>{created.push(data);return {id:"r"+created.length,version:1,...data};})},auditLog:{create:jest.fn(async({data})=>{audits.push(data);})}};
  return {service:new MinimumWageRegionsService({$transaction:jest.fn(fn=>fn(tx))} as never,{} as never,{contextFields:()=>({})} as never),created,audits};
 }
 it("creates valid rows, reports each invalid row and keeps the batch for history",async()=>{
  const {service,created,audits}=fixture(["Vùng I"]);
  const result=await service.importRegions(admin,{fields:[0,1,2],columns:["A","B","C"],rows:[{cells:["Vùng II","4,730,000","Hoạt động"]},{cells:["Vùng I","5310000",""]},{cells:["Vùng III","x",""]},{cells:["Vùng II","1",""]},{cells:["Vùng IV","3700000","Không hoạt động"]}]});
  expect(result).toEqual({job:expect.any(String),total:5,success:2});
  expect(created).toEqual([expect.objectContaining({name:"Vùng II",active:true}),expect.objectContaining({name:"Vùng IV",active:false})]);
  const batch=audits.find(audit=>audit.action==="minimum_wage_region.import")!.afterValue as {rows:{error?:string}[]};
  expect(batch.rows.map(row=>row.error??"ok")).toEqual(["ok","Tiêu đề vùng lương đã có.","Số tiền không hợp lệ.","Tiêu đề vùng lương đã có.","ok"]);
 });
 it("needs Tiêu đề and Số tiền and company management",async()=>{
  const {service}=fixture();
  await expect(service.importRegions(admin,{fields:[0,2],columns:["A","B"],rows:[{cells:["A","Hoạt động"]}]})).rejects.toThrow("Tiêu đề và Số tiền");
  const denied=new MinimumWageRegionsService({$transaction:jest.fn()} as never,{grantsFor:jest.fn().mockResolvedValue([])} as never,{} as never);
  await expect(denied.importRegions({account:{id:"u"}} as never,{fields:[0,1],columns:["A","B"],rows:[{cells:["A","1"]}]})).rejects.toThrow("toàn công ty");
  await expect(denied.importHistory({account:{id:"u"}} as never)).rejects.toThrow("toàn công ty");
 });
});
