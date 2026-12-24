import {EmployeeEmploymentService} from "./employee-employment.service";

const admin={account:{id:"admin",adminRole:"system_admin"}} as never;
function reasonFixture(){
 const before={id:"reason",name:"Old",active:true,version:2,description:"<p>Kept</p>",departmentIds:["dept"],positionIds:["position"],accountIds:["account"]};
 const tx={$queryRaw:jest.fn().mockResolvedValue([{id:"reference"}]),employeeEmploymentReason:{findUnique:jest.fn().mockResolvedValue(null),findFirst:jest.fn().mockResolvedValue(null),create:jest.fn().mockImplementation(({data})=>({id:"new",version:1,...data})),delete:jest.fn().mockResolvedValue({id:"reason"}),update:jest.fn().mockImplementation(({data})=>({...before,...data,version:3}))},employeeEmploymentEvent:{count:jest.fn().mockResolvedValue(0)},auditLog:{create:jest.fn()}};
 const prisma={$transaction:jest.fn(fn=>fn(tx)),employeeEmploymentReason:{findMany:jest.fn()},department:{findMany:jest.fn()},jobPosition:{findMany:jest.fn()},userAccount:{findMany:jest.fn()}};
 const service=new EmployeeEmploymentService(prisma as never,{grantsFor:jest.fn().mockResolvedValue([{scope:"department"}])} as never,{contextFields:()=>({})} as never,{} as never,{} as never);
 return {service,prisma,tx,before};
}
it("protects the detailed reason catalog and writes before reading reference or account metadata",async()=>{
 const {service,prisma}=reasonFixture(),user={account:{id:"department-manager"}} as never;
 await expect(service.reasonCatalog(user)).rejects.toThrow("toàn công ty");await expect(service.saveReason(user,{name:"No"})).rejects.toThrow("toàn công ty");
 expect(prisma.userAccount.findMany).not.toHaveBeenCalled();expect(prisma.$transaction).not.toHaveBeenCalled();
});
it("honors inactive creation, removes unsafe HTML and keeps description content out of audit",async()=>{
 const {service,tx}=reasonFixture();const result=await service.saveReason(admin,{name:" QA ",active:false,description:'<p><strong>Visible</strong><img src=x onerror="bad()"><script>bad()</script></p>'});
 expect(result.active).toBe(false);expect(result.description).toContain("<strong>Visible</strong>");expect(result.description).not.toMatch(/<script|<img|onerror=/);
 const data=tx.auditLog.create.mock.calls[0][0].data;expect(data.afterValue.descriptionChanged).toBe(true);expect(JSON.stringify(data)).not.toContain("Visible");
});
it("validates referenced catalogs under shared row locks and rejects nonexistent selections atomically",async()=>{
 const {service,tx}=reasonFixture();tx.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
 await expect(service.saveReason(admin,{name:"QA",departmentIds:["forged"]})).rejects.toThrow("không còn tồn tại");
 expect(tx.$queryRaw.mock.calls[1][0].strings.join("")).toContain("FOR SHARE");expect(tx.employeeEmploymentReason.create).not.toHaveBeenCalled();expect(tx.auditLog.create).not.toHaveBeenCalled();
});
it("retains omitted selections but clears explicit empty lists when editing",async()=>{
 const {service,tx,before}=reasonFixture();tx.employeeEmploymentReason.findUnique.mockResolvedValue(before as never);
 const result=await service.saveReason(admin,{id:before.id,version:2,name:"Edited",positionIds:[],accountIds:[]});
 expect(result.departmentIds).toEqual(["dept"]);expect(result.positionIds).toEqual([]);expect(result.accountIds).toEqual([]);expect(result.description).toBe("<p>Kept</p>");
 expect(tx.employeeEmploymentReason.update).toHaveBeenCalledWith({where:{id:"reason",version:2},data:expect.objectContaining({updatedById:"admin",version:{increment:1}})});
});
it("rejects stale changes before validating references or mutating a reason",async()=>{
 const {service,tx,before}=reasonFixture();tx.employeeEmploymentReason.findUnique.mockResolvedValue(before as never);
 await expect(service.saveReason(admin,{id:before.id,version:1,name:"Edited",departmentIds:["new"]})).rejects.toThrow("đã thay đổi");
 expect(tx.$queryRaw).toHaveBeenCalledTimes(1);expect(tx.employeeEmploymentReason.update).not.toHaveBeenCalled();expect(tx.auditLog.create).not.toHaveBeenCalled();
});

it("keeps used and stale reasons intact, and deletes an unused reason with one audit entry",async()=>{
 const {service,tx,before}=reasonFixture();tx.employeeEmploymentReason.findUnique.mockResolvedValue(before as never);
 await expect(service.removeReason(admin,"reason",1)).rejects.toThrow("đã thay đổi");
 tx.employeeEmploymentEvent.count.mockResolvedValue(1);
 await expect(service.removeReason(admin,"reason",2)).rejects.toThrow("lịch trạng thái");
 expect(tx.employeeEmploymentReason.delete).not.toHaveBeenCalled();expect(tx.auditLog.create).not.toHaveBeenCalled();
 tx.employeeEmploymentEvent.count.mockResolvedValue(0);
 await expect(service.removeReason(admin,"reason",2)).resolves.toEqual({id:"reason"});
 expect(tx.employeeEmploymentReason.delete).toHaveBeenCalledWith({where:{id:"reason",version:2}});
 expect(tx.auditLog.create).toHaveBeenCalledTimes(1);expect(tx.auditLog.create.mock.calls[0][0].data.action).toBe("employee_employment.reason_delete");
 expect(tx.$queryRaw.mock.calls.some(call=>call[0].join?.("").includes("FOR UPDATE"))).toBe(true);
});
it("authorizes deletion and history before touching catalog or audit data",async()=>{
 const {service,prisma}=reasonFixture(),user={account:{id:"department-manager"}} as never;
 await expect(service.removeReason(user,"reason",2)).rejects.toThrow("toàn công ty");
 await expect(service.reasonHistory(user,"reason",{})).rejects.toThrow("toàn công ty");expect(prisma.$transaction).not.toHaveBeenCalled();
});
