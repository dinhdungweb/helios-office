import {EmployeeEmploymentService} from "./employee-employment.service";
const admin={account:{id:"admin",adminRole:"system_admin"}} as never;
function fixture(extra:Record<string,unknown>={}){
 const tx={$queryRaw:jest.fn().mockResolvedValue([{id:"e"}]),employee:{findUnique:jest.fn().mockResolvedValue({id:"e",departmentId:"d"}),findUniqueOrThrow:jest.fn().mockResolvedValue({id:"e",status:"active",startDate:new Date("2026-01-01"),employmentState:null,userAccount:null,...extra})},employeeEmploymentEvent:{create:jest.fn()},employeeEmploymentReason:{findFirst:jest.fn()},auditLog:{create:jest.fn()}},prisma={employee:tx.employee,$transaction:jest.fn(fn=>fn(tx))},scopes={grantsFor:jest.fn().mockResolvedValue([]),resolve:jest.fn().mockResolvedValue({level:"company",employeeIds:[],departmentIds:[]})},service=new EmployeeEmploymentService(prisma as never,scopes as never,{contextFields:()=>({})} as never,{} as never);
 return {service,tx,prisma,scopes};
}
it("does not turn self read access into permission to change employment status",async()=>{
 const {service,prisma}=fixture();await expect(service.create({account:{id:"u",employeeId:"e"}} as never,"e",{version:0,status:"LEAVE_SICK",startsOn:"2026-12-12"})).rejects.toThrow("quyền");expect(prisma.$transaction).not.toHaveBeenCalled();
});
it("checks real management grants and the employee department scope",async()=>{
 const {service,scopes,prisma}=fixture();scopes.grantsFor.mockResolvedValue([{scope:"department"}] as never);scopes.resolve.mockResolvedValue({level:"department",employeeIds:[],departmentIds:["other"]});await expect(service.create({account:{id:"u"}} as never,"e",{version:0,status:"WORKING",startsOn:"2026-12-12"})).rejects.toThrow("Không tìm thấy");expect(prisma.$transaction).not.toHaveBeenCalled();
});
it("rejects invalid date boundaries and reasons on working statuses before mutation",async()=>{
 for(const input of [{status:"WORKING",startsOn:"2026-02-30"},{status:"LEAVE_UNPAID",startsOn:"2026-12-12",endsOn:"2026-12-11"},{status:"WORKING",startsOn:"2026-12-12",endsOn:"2026-12-13"},{status:"WORKING",startsOn:"2026-12-12",blockAccount:true},{status:"WORKING",startsOn:"2026-12-12",reasonId:"r"}]){const {service,prisma}=fixture();await expect(service.create(admin,"e",{version:0,...input} as never)).rejects.toThrow();expect(prisma.$transaction).not.toHaveBeenCalled();}
});
it("locks the employee before rejecting a stale status revision",async()=>{
 const {service,tx}=fixture({employmentState:{version:2}});await expect(service.create(admin,"e",{version:1,status:"WORKING",startsOn:"2026-12-12"})).rejects.toThrow("đã thay đổi");expect(tx.$queryRaw).toHaveBeenCalled();expect(tx.employeeEmploymentEvent.create).not.toHaveBeenCalled();expect(tx.auditLog.create).not.toHaveBeenCalled();
});
it("never closes a system administrator or the acting account through a status change",async()=>{
 for(const account of [{id:"protected",adminRole:"system_admin"},{id:"admin",adminRole:"user"}]){const {service,tx}=fixture({userAccount:account});await expect(service.create(admin,"e",{version:0,status:"STOP_WORKING",startsOn:"2026-12-12",blockAccount:true})).rejects.toThrow("Không thể đóng");expect(tx.employeeEmploymentEvent.create).not.toHaveBeenCalled();}
});
it("requires an active real catalog reason, rather than accepting a forged ID",async()=>{
 const {service,tx}=fixture();tx.employeeEmploymentReason.findFirst.mockResolvedValue(null);await expect(service.create(admin,"e",{version:0,status:"STOP_WORKING",startsOn:"2026-12-12",reasonId:"forged"})).rejects.toThrow("Lý do nghỉ");expect(tx.employeeEmploymentEvent.create).not.toHaveBeenCalled();
});
it("compares the account role and status again at the write and rolls back a concurrent role change",async()=>{
 const {service,tx}=fixture({employmentState:{baseStatus:"active"},terminations:[],employmentEvents:[{id:"event",status:"LEAVE_SICK",startsOn:new Date("2026-12-12"),endsOn:null,createdAt:new Date("2026-12-01"),blockAccount:true,accountLockedAt:null}],userAccount:{id:"target",adminRole:"user",accountStatus:"active",sessionsRevokedAt:null}});
 const guarded={...tx,userAccount:{updateMany:jest.fn().mockResolvedValue({count:0})},employeeEmploymentEvent:{update:jest.fn()}};
 await expect(service["applyLocked"](guarded as never,"e",new Date("2026-12-12T02:00:00Z"))).rejects.toThrow("Tài khoản vừa thay đổi");
 expect(guarded.userAccount.updateMany).toHaveBeenCalledWith({where:{id:"target",accountStatus:"active",adminRole:{not:"system_admin"}},data:{accountStatus:"closed",closedAt:expect.any(Date),sessionsRevokedAt:expect.any(Date)}});expect(guarded.employeeEmploymentEvent.update).not.toHaveBeenCalled();
});
it("keeps a system administrator safe when a previously scheduled close becomes effective",async()=>{
 const {service,tx}=fixture({employmentState:{baseStatus:"active"},terminations:[],employmentEvents:[{id:"event",status:"LEAVE_SICK",startsOn:new Date("2026-12-12"),createdAt:new Date("2026-12-01"),blockAccount:true,accountLockedAt:null}],userAccount:{id:"target",adminRole:"system_admin",accountStatus:"active"}});
 const guarded={...tx,userAccount:{updateMany:jest.fn()},employeeEmploymentEvent:{update:jest.fn()}};
 await service["applyLocked"](guarded as never,"e",new Date("2026-12-12T02:00:00Z"));expect(guarded.userAccount.updateMany).not.toHaveBeenCalled();expect(guarded.employeeEmploymentEvent.update).not.toHaveBeenCalled();
});
