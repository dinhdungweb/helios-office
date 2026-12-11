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
