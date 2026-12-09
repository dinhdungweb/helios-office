import {AttendanceTemplateService} from "./attendance-template.service";
import type {AuthenticatedUser} from "../auth/auth.types";
const user={account:{id:"u",employeeId:"e",adminRole:"admin"}} as unknown as AuthenticatedUser;
const fixture={id:"t",name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:new Date("2026-12-01"),effectiveTo:null,subjectMode:"list",matchMode:"and",employeeIds:["e","outside"],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:["e"],createdById:"other",mealShiftFormula:"IF(WORKED_MINUTES >= 360,1,0)",mealOvertimeFormula:"0",description:""};
function setup(){
 const prisma={attendanceTemplate:{findFirst:jest.fn().mockResolvedValue(fixture),findMany:jest.fn().mockResolvedValue([fixture]),count:jest.fn().mockResolvedValue(1)},employee:{findMany:jest.fn().mockResolvedValue([{id:"e",code:"E",startDate:new Date("2026-01-01"),endDate:null}]),count:jest.fn().mockResolvedValue(1)},attendanceDay:{findMany:jest.fn().mockResolvedValue([{employeeId:"e",workDate:new Date("2026-12-01"),shiftId:"s",workedMinutes:480,workUnits:1,paidLeaveUnits:0,overtimeMinutes:0,lateMinutes:0,earlyMinutes:0,status:"on_time",flags:[],policySnapshot:null}])},userAccount:{findMany:jest.fn().mockResolvedValue([])},$transaction:jest.fn()};
 const scopes={resolve:jest.fn().mockResolvedValue({level:"self"}),employeeWhere:jest.fn().mockReturnValue({id:{in:["e"]}})},audit={contextFields:jest.fn()},calculation={timezone:jest.fn().mockResolvedValue("Asia/Ho_Chi_Minh")};
 return {prisma,scopes,service:new AttendanceTemplateService(prisma as never,scopes as never,audit as never,calculation as never)};
}
describe("attendance template scope and report",()=>{
 beforeEach(()=>jest.useFakeTimers().setSystemTime(new Date("2026-12-09T10:00:00+07:00")));
 afterEach(()=>jest.useRealTimers());
 it("allows viewer to read but not edit another account's template",async()=>{
  const {service,prisma}=setup();
  await expect(service.update(user,"t",{} as never)).rejects.toThrow("Chỉ người tạo");
  expect(prisma.$transaction).not.toHaveBeenCalled();
 });
 it("intersects template membership and existing data scope, reads actual figures and formulas",async()=>{
  const {service,prisma}=setup();
  const report=await service.report(user,"t",{month:"2026-12"});
  expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{AND:expect.arrayContaining([{id:{in:["e"]}},{id:{in:["e","outside"]}}])}}));
  expect(prisma.attendanceDay.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({employeeId:{in:["e"]}})}));
  expect(report.items[0].cells[0]).toMatchObject({result:{workedMinutes:480,workUnits:1},meal:{shift:1,total:1}});
  expect(report.items[0].cells[10]).toEqual({date:"2026-12-11",result:null,meal:null});
 });
 it("does not query employees for inaccessible templates",async()=>{
  const {service,prisma}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce(null);
  await expect(service.report(user,"hidden",{month:"2026-12"})).rejects.toThrow("Không tìm thấy");
  expect(prisma.employee.findMany).not.toHaveBeenCalled();
 });
});
