import { AssignmentAutoAttendanceScheduler } from "./assignment-auto-attendance.scheduler";
const cfg={kind:"mobile",category:"regular",mode:"fixed",from:"2026-12-04",to:"2026-12-04",cycle:3,conditions:[],rows:[{employeeIds:["qa"],date:"2026-12-04",slots:{fixed:["evening"]},departmentId:"support",positionId:"position",autoAttendance:true}],fileIds:[]};
function setup() {
 const prisma={shiftAssignmentPlan:{findMany:jest.fn().mockResolvedValue([{id:"plan",title:"QA",config:cfg,scope:{level:"company"},updatedAt:new Date("2026-12-04")}])},employee:{findMany:jest.fn().mockResolvedValue([{id:"qa",departmentId:"srg",startDate:new Date("2026-01-01"),endDate:null}])}};
 const calculation={timezone:jest.fn().mockResolvedValue("Asia/Ho_Chi_Minh"),recalculate:jest.fn().mockResolvedValue({})};
 return {prisma,calculation,scheduler:new AssignmentAutoAttendanceScheduler(prisma as never,calculation as never)};
}
describe("AT-31 mobile auto-attendance scheduler",()=>{
 beforeEach(()=>jest.useFakeTimers().setSystemTime(new Date("2026-12-05T18:00:00+07:00")));
 afterEach(()=>jest.useRealTimers());
 it("recalculates yesterday/today for the employee with mobile auto-attendance",async()=>{const {scheduler,calculation}=setup();await scheduler.run();expect(calculation.recalculate).toHaveBeenCalledWith({from:"2026-12-04",to:"2026-12-05",employeeIds:["qa"],source:"recalculation"});});
 it("does nothing when there are no active plans",async()=>{const {scheduler,prisma,calculation}=setup();prisma.shiftAssignmentPlan.findMany.mockResolvedValue([]);await scheduler.run();expect(prisma.employee.findMany).not.toHaveBeenCalled();expect(calculation.recalculate).not.toHaveBeenCalled();});
 it("does not start another calculation while its previous tick is running",async()=>{const {scheduler,calculation}=setup();let release!:()=>void;calculation.recalculate.mockImplementation(()=>new Promise(resolve=>{release=()=>resolve({});}));const first=scheduler.run();for(let i=0;i<6;i++)await Promise.resolve();await scheduler.run();expect(calculation.recalculate).toHaveBeenCalledTimes(1);release();await first;});
});
