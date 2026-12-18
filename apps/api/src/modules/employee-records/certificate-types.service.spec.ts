import {CertificateTypesService} from "./certificate-types.service";
it("requires company profile-management grants even when an account claims a management key",async()=>{
 const scopes={grantsFor:jest.fn().mockResolvedValue([{scope:"department"}])},prisma={employeeCertificateType:{findMany:jest.fn().mockResolvedValue([])},$transaction:jest.fn()},service=new CertificateTypesService(prisma as never,scopes as never,{} as never),user={account:{id:"u",effectivePermissionKeys:["employees.department.manage"]}};
 await expect(service.create(user as never,"QA")).rejects.toThrow("toàn công ty");expect(prisma.$transaction).not.toHaveBeenCalled();expect((await service.list(user as never)).canManage).toBe(false);scopes.grantsFor.mockResolvedValue([{scope:"company"}]);expect((await service.list(user as never)).canManage).toBe(true);scopes.grantsFor.mockResolvedValue([]);expect((await service.list(user as never)).canManage).toBe(false);
});
it("rejects stale catalog versions before changing or auditing an item",async()=>{
 const tx={$queryRaw:jest.fn(),employeeCertificateType:{findUnique:jest.fn().mockResolvedValue({id:"t",version:2}),update:jest.fn()},auditLog:{create:jest.fn()}},prisma={$transaction:jest.fn(fn=>fn(tx))},service=new CertificateTypesService(prisma as never,{} as never,{} as never);
 await expect(service.update({account:{id:"admin",adminRole:"system_admin"}} as never,"t",{version:1,name:"QA"})).rejects.toThrow("đã thay đổi");expect(tx.employeeCertificateType.update).not.toHaveBeenCalled();expect(tx.auditLog.create).not.toHaveBeenCalled();
});

describe("HR-24 certificate type catalog",()=>{
 const admin={account:{id:"admin",adminRole:"system_admin",employeeId:null}} as never;
 const make=(rows:{id:string;name:string;active:boolean;version:number}[]=[])=>{
  const audits:{action:string;entityId:string;afterValue?:unknown}[]=[];
  const tx={$queryRaw:jest.fn(),auditLog:{create:jest.fn(async({data})=>{audits.push(data);return data;})},
   employeeQualificationCertificateType:{count:jest.fn().mockResolvedValue(0)},
   employeeCertificateType:{findMany:jest.fn(async()=>rows),findFirst:jest.fn(async({where})=>rows.find(row=>where.name?.in?.includes(row.name))??null),findUnique:jest.fn(async({where})=>rows.find(row=>row.id===where.id)??null),
    create:jest.fn(async({data})=>{const row={id:"n"+rows.length,version:1,active:true,...data};rows.push(row);return row;}),delete:jest.fn()}};
  const service=new CertificateTypesService({$transaction:jest.fn(fn=>fn(tx)),auditLog:{findMany:jest.fn().mockResolvedValue([])}} as never,{} as never,{contextFields:()=>({})} as never);
  return {service,tx,audits,rows};
 };
 it("imports rows one by one and records the batch",async()=>{
  const {service,audits}=make([{id:"a",name:"IELTS",active:true,version:1}]);
  const result=await service.importTypes(admin,{fields:[0,1],columns:["A","B"],rows:[{cells:["TOEIC","Không hoạt động"]},{cells:["IELTS",""]},{cells:["",""]},{cells:["CMA","Tạm"]}]});
  expect(result).toMatchObject({total:4,success:1});
  const batch=audits.find(entry=>entry.action==="employee_certificate_type.import") as {afterValue:{rows:{error?:string}[]}};
  expect(batch.afterValue.rows.map(row=>row.error??"")).toEqual(["","Tên loại chứng chỉ đã có.","Nhập tên loại chứng chỉ từ 1 đến 200 ký tự.","Trạng thái chỉ nhận Hoạt động hoặc Không hoạt động."]);
 });
 it("requires the name field and refuses to delete a type in use",async()=>{
  const {service,tx}=make([{id:"a",name:"IELTS",active:true,version:1}]);
  await expect(service.importTypes(admin,{fields:[1],columns:["A"],rows:[{cells:["1"]}]})).rejects.toThrow("Tên loại chứng chỉ");
  tx.employeeQualificationCertificateType.count.mockResolvedValue(2);
  await expect(service.remove(admin,"a",1)).rejects.toThrow("đang gắn");expect(tx.employeeCertificateType.delete).not.toHaveBeenCalled();
 });
 it("creates several rows from Trial's Tạo mới form, rejecting duplicates",async()=>{
  const {service}=make([{id:"a",name:"IELTS",active:true,version:1}]);
  await expect(service.createMany(admin,["TOEIC","TOEIC"])).rejects.toThrow("không trùng");
  await expect(service.createMany(admin,["IELTS"])).rejects.toThrow("đã có");
  expect((await service.createMany(admin,["TOEIC","CMA"])).items).toHaveLength(2);
 });
});
