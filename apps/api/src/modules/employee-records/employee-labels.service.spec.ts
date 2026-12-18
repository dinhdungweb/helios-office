import {EmployeeLabelsService,normalizeEmployeeLabel} from "./employee-labels.service";
const admin={account:{id:"admin",adminRole:"system_admin"}} as never;
it("normalizes custom colors and rejects unsafe CSS or blank titles",()=>{
 expect(normalizeEmployeeLabel(" QA ","#AbC")).toEqual({name:"QA",color:"#aabbcc"});
 for(const color of ["red","url(https://example.com)","#12345678","#fffffg"])expect(()=>normalizeEmployeeLabel("QA",color)).toThrow();
 expect(()=>normalizeEmployeeLabel(" ","#ffffff")).toThrow();
});
it("requires real company management grants for catalog mutations",async()=>{
 const scopes={grantsFor:jest.fn().mockResolvedValue([{scope:"department"}])},prisma={$transaction:jest.fn()},service=new EmployeeLabelsService(prisma as never,scopes as never,{} as never);
 await expect(service.create({account:{id:"u"}} as never,{name:"QA",color:"#ffffff"})).rejects.toThrow("toàn công ty");
 expect(prisma.$transaction).not.toHaveBeenCalled();
});
it("rejects stale catalog updates before auditing",async()=>{
 const tx={$queryRaw:jest.fn(),employeeLabel:{findUnique:jest.fn().mockResolvedValue({id:"l",version:2}),update:jest.fn()},auditLog:{create:jest.fn()}},service=new EmployeeLabelsService({$transaction:jest.fn(fn=>fn(tx))} as never,{} as never,{} as never);
 await expect(service.update(admin,"l",{version:1,name:"QA"})).rejects.toThrow("đã thay đổi");expect(tx.employeeLabel.update).not.toHaveBeenCalled();expect(tx.auditLog.create).not.toHaveBeenCalled();
});
it("does not allow a self account without management grants to assign labels",async()=>{
 const prisma={employee:{findUnique:jest.fn().mockResolvedValue({id:"self",departmentId:"d"})},$transaction:jest.fn()},scopes={grantsFor:jest.fn().mockResolvedValue([])},service=new EmployeeLabelsService(prisma as never,scopes as never,{} as never);
 await expect(service.assign({account:{id:"u",employeeId:"self"}} as never,"self",{version:0,labelIds:[]})).rejects.toThrow("quyền");expect(prisma.$transaction).not.toHaveBeenCalled();
});
it("hides out-of-scope employees despite a real department grant",async()=>{
 const prisma={employee:{findUnique:jest.fn().mockResolvedValue({id:"other",departmentId:"other-d"})},$transaction:jest.fn()},scopes={grantsFor:jest.fn().mockResolvedValue([{scope:"department"}]),resolve:jest.fn().mockResolvedValue({level:"department",employeeIds:["self"],departmentIds:["own-d"]})},service=new EmployeeLabelsService(prisma as never,scopes as never,{} as never);
 await expect(service.assign({account:{id:"u"}} as never,"other",{version:0,labelIds:[]})).rejects.toThrow("Không tìm thấy");expect(prisma.$transaction).not.toHaveBeenCalled();
});
it("checks selection versions under the employee lock before modifying links",async()=>{
 const tx={$queryRaw:jest.fn(),employeeLabelSelection:{findUnique:jest.fn().mockResolvedValue({version:2})},employeeLabelAssignment:{deleteMany:jest.fn()},auditLog:{create:jest.fn()}},prisma={employee:{findUnique:jest.fn().mockResolvedValue({id:"e",departmentId:"d"})},$transaction:jest.fn(fn=>fn(tx))},scopes={resolve:jest.fn().mockResolvedValue({level:"company"})},service=new EmployeeLabelsService(prisma as never,scopes as never,{} as never);
 await expect(service.assign(admin,"e",{version:1,labelIds:[]})).rejects.toThrow("đã thay đổi");expect(tx.$queryRaw).toHaveBeenCalled();expect(tx.employeeLabelAssignment.deleteMany).not.toHaveBeenCalled();expect(tx.auditLog.create).not.toHaveBeenCalled();
});
it("rejects a new assignment of an archived label while retaining an existing one",async()=>{
 const tx={$queryRaw:jest.fn(),employeeLabelSelection:{findUnique:jest.fn().mockResolvedValue(null),upsert:jest.fn().mockResolvedValue({version:1})},employeeLabelAssignment:{findMany:jest.fn().mockResolvedValue([]),deleteMany:jest.fn(),createMany:jest.fn()},employeeLabel:{findMany:jest.fn().mockResolvedValue([{id:"l",active:false}])},auditLog:{create:jest.fn()}},prisma={employee:{findUnique:jest.fn().mockResolvedValue({id:"e",departmentId:"d"})},$transaction:jest.fn(fn=>fn(tx))},scopes={resolve:jest.fn().mockResolvedValue({level:"company"})},audit={contextFields:()=>({})},service=new EmployeeLabelsService(prisma as never,scopes as never,audit as never);
 await expect(service.assign(admin,"e",{version:0,labelIds:["l"]})).rejects.toThrow("ngừng sử dụng");expect(tx.employeeLabelAssignment.deleteMany).not.toHaveBeenCalled();tx.employeeLabelAssignment.findMany.mockResolvedValue([{labelId:"l"}] as never);await expect(service.assign(admin,"e",{version:0,labelIds:["l"]})).resolves.toEqual({version:1,labelIds:["l"]});expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({action:"employee_label.assign",entityId:"e"})}));
});

function deletionSetup(row:unknown={id:"label",name:"QA",color:"#ffffff",version:2},links=[{employeeId:"a"},{employeeId:"b"}]){
 const tx={$queryRaw:jest.fn(),employeeLabel:{findFirst:jest.fn().mockResolvedValue(row),update:jest.fn()},employeeLabelAssignment:{findMany:jest.fn().mockResolvedValue(links),deleteMany:jest.fn()},employeeLabelSelection:{upsert:jest.fn()},auditLog:{create:jest.fn()}};
 const service=new EmployeeLabelsService({$transaction:jest.fn(fn=>fn(tx))} as never,{} as never,{contextFields:()=>({})} as never);return {service,tx};
}
it("deleting an assigned label removes only its links and invalidates each affected selection",async()=>{
 const {service,tx}=deletionSetup();
 await expect(service.remove(admin,"label",2)).resolves.toEqual({id:"label",deleted:true,affectedEmployees:2});
 expect(tx.employeeLabelAssignment.deleteMany).toHaveBeenCalledWith({where:{labelId:"label"}});
 expect(tx.employeeLabelSelection.upsert).toHaveBeenCalledTimes(2);
 for(const employeeId of ["a","b"])expect(tx.employeeLabelSelection.upsert).toHaveBeenCalledWith({where:{employeeId},create:{employeeId,version:1},update:{version:{increment:1}}});
 expect(tx.employeeLabel.update).toHaveBeenCalledWith({where:{id:"label",version:2},data:{active:false,deletedAt:expect.any(Date),version:{increment:1}}});
 expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({action:"employee_label.delete",entityType:"EmployeeLabel",entityId:"label",afterValue:{deleted:true,affectedEmployees:2}})}));
});
it("stale and already deleted labels cannot change assignments or versions",async()=>{
 for(const row of [{id:"label",version:2},null]){
  const {service,tx}=deletionSetup(row);
  await expect(service.remove(admin,"label",1)).rejects.toThrow();
  expect(tx.employeeLabelAssignment.deleteMany).not.toHaveBeenCalled();expect(tx.employeeLabel.update).not.toHaveBeenCalled();expect(tx.employeeLabelSelection.upsert).not.toHaveBeenCalled();
 }
});
it("a department manager cannot delete the company label catalog",async()=>{
 const prisma={$transaction:jest.fn()},service=new EmployeeLabelsService(prisma as never,{grantsFor:jest.fn().mockResolvedValue([{scope:"department"}])} as never,{} as never);
 await expect(service.remove({account:{id:"manager"}} as never,"label",1)).rejects.toThrow("toàn công ty");expect(prisma.$transaction).not.toHaveBeenCalled();
});
it("lists catalog history for managers only, newest first, with the label name and order changes",async()=>{
 const rows=[{id:"3",action:"employee_label.delete",createdAt:new Date("2026-12-18T03:00:00Z"),beforeValue:{name:"CTV"},afterValue:{deleted:true},actorAccount:null,employee:{fullName:"QA Admin"}},
  {id:"2",action:"employee_label.order",createdAt:new Date("2026-12-18T02:00:00Z"),beforeValue:null,afterValue:{ids:["a"]},actorAccount:{displayName:"Admin"},employee:null}];
 const prisma={auditLog:{findMany:jest.fn().mockResolvedValue(rows)}},service=new EmployeeLabelsService(prisma as never,{grantsFor:jest.fn().mockResolvedValue([])} as never,{} as never);
 await expect(service.history({account:{id:"u"}} as never,{})).rejects.toThrow("toàn công ty");
 expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
 const result=await service.history(admin,{action:"update",from:"2026-12-01",page:1});
 expect(prisma.auditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({entityType:"EmployeeLabel",action:{in:["employee_label.update","employee_label.order"]},createdAt:expect.objectContaining({gte:expect.any(Date)})})}));
 expect(result.entries).toEqual([expect.objectContaining({action:"delete",actor:"QA Admin",subject:"nhãn CTV",changedFields:[]}),expect.objectContaining({action:"update",actor:"Admin",subject:"thứ tự nhãn",changedFields:[]})]);
 prisma.auditLog.findMany.mockResolvedValueOnce([{id:"4",action:"employee_label.update",createdAt:new Date(),beforeValue:{name:"A",color:"#000000",active:true},afterValue:{name:"B",color:"#000000",active:true},actorAccount:null,employee:null}]);
 expect((await service.history(admin,{})).entries[0]).toEqual(expect.objectContaining({subject:"nhãn B",changedFields:["Tên nhãn"]}));
 await expect(service.history(admin,{from:"2026-02-30"})).rejects.toThrow("không hợp lệ");
});
