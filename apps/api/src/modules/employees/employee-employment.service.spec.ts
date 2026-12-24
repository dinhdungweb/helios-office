import {EmployeeEmploymentService} from "./employee-employment.service";
const admin={account:{id:"admin",adminRole:"system_admin"}} as never;
function fixture(extra:Record<string,unknown>={}){
 const tx={$queryRaw:jest.fn().mockResolvedValue([{id:"e"}]),employee:{findUnique:jest.fn().mockResolvedValue({id:"e",departmentId:"d"}),findUniqueOrThrow:jest.fn().mockResolvedValue({id:"e",status:"active",startDate:new Date("2026-01-01"),employmentState:null,userAccount:null,...extra})},employeeEmploymentEvent:{create:jest.fn()},employeeEmploymentReason:{findFirst:jest.fn()},auditLog:{create:jest.fn()}},prisma={employee:tx.employee,$transaction:jest.fn(fn=>fn(tx))},scopes={grantsFor:jest.fn().mockResolvedValue([]),resolve:jest.fn().mockResolvedValue({level:"company",employeeIds:[],departmentIds:[]})},service=new EmployeeEmploymentService(prisma as never,scopes as never,{contextFields:()=>({})} as never,{} as never,{} as never);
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

function departureFixture(){
 const {tx,scopes}=fixture({startDate:new Date("2018-01-01")});
 const transaction={...tx,
  employeeEmploymentEvent:{findFirst:jest.fn().mockResolvedValue(null),create:jest.fn().mockImplementation(({data})=>data)},
  employeeEmploymentState:{upsert:jest.fn().mockResolvedValue({version:1})},
  employeeWorkHistory:{create:jest.fn()}
 };
 const lifecycle={scheduleIn:jest.fn().mockImplementation(async (_tx,_id,input)=>({id:"t",lastWorkingDate:new Date(input.lastWorkingDate)})),
  completeIn:jest.fn().mockResolvedValue({id:"t"}),syncKeycloak:jest.fn()};
 const service=new EmployeeEmploymentService({employee:tx.employee,$transaction:(run:(client:typeof transaction)=>unknown)=>run(transaction)} as never,scopes as never,{contextFields:()=>({})} as never,{} as never,lifecycle as never);
 return {service,transaction,lifecycle};
}
it("routes a planned departure through the lifecycle transaction without a second work history entry",async()=>{
 const {service,transaction,lifecycle}=departureFixture();
 transaction.employeeEmploymentReason.findFirst.mockResolvedValue({name:"Theo nguyện vọng"});
 await service.create(admin,"e",{version:0,status:"STOP_WORKING",startsOn:"2096-03-01",reasonId:"reason",handoverStatus:"2",handoverNote:"QA"});
 expect(lifecycle.scheduleIn).toHaveBeenCalledWith(transaction,"e",{lastWorkingDate:"2096-02-29",reason:"Theo nguyện vọng",handover:"Đang bàn giao\nQA"},expect.objectContaining({accountId:"admin"}));
 expect(transaction.employeeEmploymentEvent.create).toHaveBeenCalledWith({data:expect.objectContaining({id:"termination:t",reasonId:"reason",blockAccount:true,handoverStatus:"2"})});
 expect(transaction.employeeWorkHistory.create).not.toHaveBeenCalled();
 expect(lifecycle.completeIn).not.toHaveBeenCalled();
});
it("finishes an effective departure on save and synchronizes the account only after the transaction",async()=>{
 const {service,transaction,lifecycle}=departureFixture();
 await service.create(admin,"e",{version:0,status:"STOP_WORKING",startsOn:"2019-01-02",reasonText:"Manual"});
 expect(lifecycle.completeIn).toHaveBeenCalledWith(transaction,expect.objectContaining({id:"t"}),expect.any(Date));
 expect(lifecycle.syncKeycloak).toHaveBeenCalledWith({id:"t"});
});
it("prevents an existing status from silently overriding a departure and preserves protected accounts",async()=>{
 const {service,transaction,lifecycle}=departureFixture();
 transaction.employeeEmploymentEvent.findFirst.mockResolvedValue({id:"other"});
 await expect(service.create(admin,"e",{version:0,status:"STOP_WORKING",startsOn:"2099-01-01",reasonText:"Manual"})).rejects.toThrow("Đã có lịch");
 expect(lifecycle.scheduleIn).not.toHaveBeenCalled();
 const self=fixture({userAccount:{id:"admin",adminRole:"user"}});
 await expect(self.service.create(admin,"e",{version:0,status:"STOP_WORKING",startsOn:"2099-01-01"})).rejects.toThrow("Không thể đóng");
});

it("does not allow a manual reason to bypass a configured catalog",async()=>{
 const {service,transaction,lifecycle}=departureFixture();
 transaction.employeeEmploymentReason.findFirst.mockResolvedValue({name:"Configured"});
 await expect(service.create(admin,"e",{version:0,status:"STOP_WORKING",startsOn:"2099-01-01",reasonText:"Manual"})).rejects.toThrow("danh mục");
 expect(lifecycle.scheduleIn).not.toHaveBeenCalled();
});
