jest.mock("jose",()=>({}));
import { AssignmentPlanFilesPolicy } from "./assignment-plan-files.policy";
const user={account:{id:"admin",adminRole:"system_admin",effectivePermissionKeys:[]}} as never;
describe("AT-31 attachment policy",()=>{
 const files={registerPolicy:jest.fn()};const prisma={shiftAssignmentPlan:{findMany:jest.fn().mockResolvedValue([])}};const scopes={resolve:jest.fn().mockResolvedValue({level:"company"})};const policy=new AssignmentPlanFilesPolicy(files as never,prisma as never,scopes as never);
 it("registers its purpose",()=>{policy.onModuleInit();expect(files.registerPolicy).toHaveBeenCalledWith(policy);});
 it("accepts only the manager's own account as owner",async()=>{expect(await policy.canUpload(user,{ownerType:"UserAccount",ownerId:"admin"})).toBe(true);expect(await policy.canUpload(user,{ownerType:"UserAccount",ownerId:"foreign"})).toBe(false);});
 it("does not expose another account's cloud files",async()=>{expect(await policy.canRead(user,{ownerType:"UserAccount",ownerId:"foreign"} as never)).toBe(false);expect(await policy.canRead(user,{ownerType:null,ownerId:null} as never)).toBe(false);});
 it("does not allow an ordinary employee to upload",async()=>{expect(await policy.canUpload({account:{id:"employee",effectivePermissionKeys:[]}} as never,{ownerType:"UserAccount",ownerId:"employee"})).toBe(false);});
});
