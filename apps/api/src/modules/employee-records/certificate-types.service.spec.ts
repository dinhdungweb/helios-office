import {CertificateTypesService} from "./certificate-types.service";
it("requires company profile-management grants even when an account claims a management key",async()=>{
 const scopes={grantsFor:jest.fn().mockResolvedValue([{scope:"department"}])},prisma={employeeCertificateType:{findMany:jest.fn().mockResolvedValue([])},$transaction:jest.fn()},service=new CertificateTypesService(prisma as never,scopes as never,{} as never),user={account:{id:"u",effectivePermissionKeys:["employees.department.manage"]}};
 await expect(service.create(user as never,"QA")).rejects.toThrow("toàn công ty");expect(prisma.$transaction).not.toHaveBeenCalled();expect((await service.list(user as never)).canManage).toBe(false);scopes.grantsFor.mockResolvedValue([{scope:"company"}]);expect((await service.list(user as never)).canManage).toBe(true);scopes.grantsFor.mockResolvedValue([]);expect((await service.list(user as never)).canManage).toBe(false);
});
it("rejects stale catalog versions before changing or auditing an item",async()=>{
 const tx={$queryRaw:jest.fn(),employeeCertificateType:{findUnique:jest.fn().mockResolvedValue({id:"t",version:2}),update:jest.fn()},auditLog:{create:jest.fn()}},prisma={$transaction:jest.fn(fn=>fn(tx))},service=new CertificateTypesService(prisma as never,{} as never,{} as never);
 await expect(service.update({account:{id:"admin",adminRole:"system_admin"}} as never,"t",{version:1,name:"QA"})).rejects.toThrow("đã thay đổi");expect(tx.employeeCertificateType.update).not.toHaveBeenCalled();expect(tx.auditLog.create).not.toHaveBeenCalled();
});
