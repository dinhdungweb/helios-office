import {MinimumWageRegionsService,minimumWageRegionInput} from "./minimum-wage-regions.service";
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
