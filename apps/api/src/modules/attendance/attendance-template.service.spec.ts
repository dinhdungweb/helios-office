import { calculateDay } from "./engine/attendance-engine";
import { COMPANY_ATTENDANCE_TEMPLATE_ID } from "./attendance-template-bootstrap";
import {AttendanceTemplateService,readTemplateCells} from "./attendance-template.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import type {AttendanceTemplateDto} from "./attendance-template.dto";
jest.mock("./attendance-template-catalogs",()=>({loadTemplateCatalogs:jest.fn().mockResolvedValue({departments:[{id:"d",name:"QA"}],positions:[],jobTitles:[]})}));
const user={account:{id:"u",employeeId:"e",adminRole:"admin"}} as unknown as AuthenticatedUser;
const fixture={id:"t",name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:new Date("2026-12-01"),effectiveTo:null,subjectMode:"list",matchMode:"and",employeeIds:["e","outside"],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:["e"],createdById:"other",mealShiftFormula:"IF(WORKED_MINUTES >= 360,1,0)",mealOvertimeFormula:"0",description:""};
function setup(){
 const prisma={request:{findMany:jest.fn().mockResolvedValue([])},department:{findMany:jest.fn().mockResolvedValue([])},attendanceTemplate:{findFirst:jest.fn().mockResolvedValue(fixture),findMany:jest.fn().mockResolvedValue([fixture]),count:jest.fn().mockResolvedValue(1)},employee:{findMany:jest.fn().mockResolvedValue([{id:"e",code:"E",fullName:"QA",department:{id:"d",name:"QA"},position:null,jobTitle:null,departmentId:"d",positionId:null,startDate:new Date("2026-01-01"),endDate:null}]),count:jest.fn().mockResolvedValue(1)},attendanceDay:{findMany:jest.fn().mockResolvedValue([{employeeId:"e",workDate:new Date("2026-12-01"),shiftId:"s",workedMinutes:480,workUnits:1,paidLeaveUnits:0,overtimeMinutes:0,lateMinutes:0,earlyMinutes:0,status:"on_time",flags:[],policySnapshot:null}])},attendanceRecalcJob:{findMany:jest.fn().mockResolvedValue([])},userAccount:{findMany:jest.fn().mockResolvedValue([])},$transaction:jest.fn()};
 const scopes={grantsFor:jest.fn().mockResolvedValue([]),resolve:jest.fn().mockResolvedValue({level:"self"}),employeeWhere:jest.fn().mockReturnValue({id:{in:["e"]}})},audit={contextFields:jest.fn()},calculation={getPolicy:jest.fn().mockResolvedValue({timesheetDisplay:"shift_units",workWeekdays:[1,2,3,4,5]}),timezone:jest.fn().mockResolvedValue("Asia/Ho_Chi_Minh")};
 Object.assign(prisma,{salaryComponent:{findMany:jest.fn().mockResolvedValue([])},attendanceTemplatePeriod:{findUnique:jest.fn().mockResolvedValue(null),findFirst:jest.fn().mockResolvedValue(null)},attendancePeriod:{findMany:jest.fn().mockResolvedValue([])},auditLog:{create:jest.fn().mockResolvedValue({id:"audit"}),findMany:jest.fn().mockResolvedValue([])},jobTitle:{findMany:jest.fn().mockResolvedValue([])},contract:{findMany:jest.fn().mockResolvedValue([])},shift:{findMany:jest.fn().mockResolvedValue([])},shiftAssignment:{findMany:jest.fn().mockResolvedValue([])},holiday:{findMany:jest.fn().mockResolvedValue([])},leaveType:{findMany:jest.fn().mockResolvedValue([])},attendanceAdjustment:{findMany:jest.fn().mockResolvedValue([])},leaveBalance:{findMany:jest.fn().mockResolvedValue([])}});
 const recalc={request:jest.fn()};
 const standards={resolverFor:jest.fn().mockResolvedValue((_target:unknown,schedule:{units:number})=>({units:schedule.units,mode:"schedule"}))};
 return {prisma,scopes,recalc,calculation,standards,service:new AttendanceTemplateService(prisma as never,scopes as never,audit as never,calculation as never,recalc as never,standards as never,{decryptAmount:jest.fn(value=>Number(value))} as never)};
}
describe("attendance template scope and report",()=>{
 beforeEach(()=>jest.useFakeTimers().setSystemTime(new Date("2026-12-09T10:00:00+07:00")));
 afterEach(()=>jest.useRealTimers());
 it("checks the same scoped page without rerunning formulas, then detects a device calculation",async()=>{
  const {service,prisma}=setup();
  const query={month:"2026-12",page:2,limit:50,q:"QA"};
  const report=await service.report(user,"t",query);
  const first=prisma.employee.findMany.mock.calls[0][0];
  prisma.attendanceDay.findMany.mockClear();
  const aggregate=jest.fn().mockResolvedValue({_count:1,_sum:{punchCount:0},_max:{calculatedAt:null}});
  Object.assign(prisma.attendanceDay,{aggregate});
  expect(report.punchVersion).toBeTruthy();
  expect(await service.reportVersion(user,"t",query)).toEqual({version:report.punchVersion});
  expect(prisma.employee.findMany).toHaveBeenLastCalledWith({
   where:first.where,orderBy:first.orderBy,skip:50,take:50,select:{id:true}
  });
  expect(aggregate).toHaveBeenCalledWith(expect.objectContaining({
   where:{employeeId:{in:["e"]},workDate:{gte:new Date("2026-12-01"),lte:new Date("2026-12-31")}}
  }));
  aggregate.mockResolvedValue({_count:1,_sum:{punchCount:1},_max:{calculatedAt:new Date()}});
  const updated=await service.reportVersion(user,"t",query);
  expect(updated.version).not.toEqual(report.punchVersion);
  expect(await service.reportVersion(user,"t",query)).toEqual(updated);
  expect(prisma.attendanceDay.findMany).not.toHaveBeenCalled();
 });
 it("never polls live days for a closed period or an inaccessible board",async()=>{
  const {service,prisma}=setup();
  Object.assign(prisma,{attendanceTemplatePeriod:{findUnique:jest.fn().mockResolvedValue({lockedAt:new Date()})}});
  expect(await service.reportVersion(user,"t",{month:"2026-12"})).toEqual({version:null});
  prisma.attendanceTemplate.findFirst.mockResolvedValue(null as never);
  await expect(service.reportVersion(user,"t",{month:"2026-12"})).rejects.toThrow(/Không tìm thấy/);
  expect(prisma.employee.findMany).not.toHaveBeenCalled();
 });
 it("names leave columns by the company sign and keeps the former name as an alias",async()=>{
  const {service,prisma}=setup();
  Object.assign(prisma,{leaveType:{findMany:jest.fn().mockResolvedValue([{code:"sick",symbol:"Ô",name:"Nghỉ ốm"},{code:"online",symbol:null,name:"Làm online"}])}});
  const leave=(await service.keywords()).formulaKeywords.filter(item=>item.key.startsWith("LEAVE_TYPE_"));
  expect(leave).toEqual([
    {key:"LEAVE_TYPE_ONLINE",targets:[],label:"Làm online",scopes:["SHIFTS","DATES"],defaults:{DATES:"SUMIFS(SHIFTS!LEAVE_TYPE_ONLINE,SHIFTS!DATE,DATE,SHIFTS!IS_MAIN,1)"}},
    {key:"LEAVE_TYPE_ONLINE",targets:["MONTH"],label:"[ONLINE] Làm online",scopes:["MONTH"],defaults:{MONTH:"SUM(DATES!LEAVE_TYPE_ONLINE)"}},
    {key:"LEAVE_TYPE_O",alias:"LEAVE_TYPE_SICK",targets:[],label:"Nghỉ ốm",scopes:["SHIFTS","DATES"],defaults:{DATES:"SUMIFS(SHIFTS!LEAVE_TYPE_O,SHIFTS!DATE,DATE,SHIFTS!IS_MAIN,1)"}},
    {key:"LEAVE_TYPE_O",alias:"LEAVE_TYPE_SICK",targets:["MONTH"],label:"[Ô] Nghỉ ốm",scopes:["MONTH"],defaults:{MONTH:"SUM(DATES!LEAVE_TYPE_O)"}},
  ]);
 });
 it("replaces a leave type only by its current name and a salary figure only for salary readers",async()=>{
  const {service,prisma,scopes}=setup();
  Object.assign(prisma,{leaveType:{findMany:jest.fn().mockResolvedValue([{code:"sick",symbol:"Ô",name:"Nghỉ ốm"}])}});
  const cell=(key:string,expression:string,kind="formula")=>({scope:"MONTH",kind,key,label:key,expression,result:"number",personal:true,company:true,description:""});
  const save=(...formulaRows:unknown[])=>service.create(user,{...fixture,effectiveFrom:"2026-12-01",employeeIds:["e"],formulaRows} as unknown as AttendanceTemplateDto);
  await expect(save(cell("LEAVE_TYPE_X","1"))).rejects.toThrow("LEAVE_TYPE_X không tồn tại");
  await expect(save(cell("LEAVE_TYPE_O","1"),cell("A","LEAVE_TYPE_SICK","column"))).rejects.toThrow("Đổi từ khóa LEAVE_TYPE_SICK thành LEAVE_TYPE_O");
  await expect(save(cell("SALARY_ALLOW","1"))).rejects.toThrow("cần quyền xem lương");
  scopes.resolve.mockResolvedValue({level:"company"});
  await expect(save(cell("SALARY_ALLOW","1","column"))).rejects.toThrow(/lương|hệ thống/);
 });
 it("uses system formula totals for a template with a custom column, even without an explicit CAL_WORKDAY override",async()=>{
  const {service,prisma}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValue({...fixture,formulaRows:[{scope:"MONTH",kind:"column",key:"OT_HOURS",label:"Giờ tăng ca",expression:"CAL_WORKHOUR_OVERTIME",result:"number",company:true,personal:true,description:""}]} as never);
  prisma.attendanceDay.findMany.mockResolvedValue([{employeeId:"e",workDate:new Date("2026-12-01"),shiftId:"s",workedMinutes:480,workUnits:1,paidLeaveUnits:0,overtimeMinutes:120,lateMinutes:0,earlyMinutes:0,status:"on_time",flags:[],policySnapshot:null,otNormalDayMinutes:120,otNormalNightMinutes:0}] as never);
  Object.assign(prisma,{shift:{findMany:jest.fn().mockResolvedValue([{id:"s",type:"fixed",workUnits:1,startMinute:480,endMinute:1020,breakStartMinute:720,breakEndMinute:780,segments:null}])}});
  const report=await service.report(user,"t",{month:"2026-12"});
  expect(report.items[0]).toMatchObject({totalUnits:1.25,calculatedCore:{CAL_WORKDAY:1.25},formulaValues:{OT_HOURS:2}});
  expect(report.items[0].cells[0]).toMatchObject({
    shiftFigures:{hours:8,units:1},
    calculatedCore:{CAL_WORKDAY:1.25,CAL_WORKHOUR:10,CAL_WORKHOUR_OVERTIME:2,CAL_WORKDAY_OVERTIME:0.25}
  });
 });
 it("filters visible templates by subject before pagination and sorts the full result",async()=>{
  const {service,prisma}=setup();
  await service.list(user,{subjectMode:"criteria",sort:"name",order:"asc",page:2,limit:10,status:"active"});
  const base={AND:[{AND:[{OR:[{createdById:"u"},{viewerIds:{has:"e"}}]},{hrFilters:false},{customFilters:false},{accessRestrictions:{none:{kind:"salary"}}}]},{},{subjectMode:"criteria"}]};
  expect(prisma.attendanceTemplate.findMany).toHaveBeenCalledWith({where:{AND:[base,{active:true}]},skip:10,take:10,orderBy:[{name:"asc"},{id:"asc"}]});
  expect(prisma.attendanceTemplate.count).toHaveBeenCalledWith({where:{AND:[base,{active:true}]}});
 });
 it("intersects saved tab groups with viewer scope before counting, paging and ordering", async () => {
  const {service,prisma}=setup();
  await service.list(user,{filter:JSON.stringify([{name:"QA",active:["active"]},{subjectMode:["list"]}]),page:2,limit:10,status:"all"});
  const base={AND:[{AND:[{OR:[{createdById:"u"},{viewerIds:{has:"e"}}]},{hrFilters:false},{customFilters:false},{accessRestrictions:{none:{kind:"salary"}}}]},{},{},
    {OR:[{name:{contains:"QA",mode:"insensitive"},active:true},{subjectMode:{in:["list"]}}]}]};
  expect(prisma.attendanceTemplate.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{AND:[base,{}]},skip:10,take:10}));
  expect(prisma.attendanceTemplate.count).toHaveBeenCalledWith({where:{AND:[base,{active:false}]}});
 });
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
  expect(report.items[0].cells[10]).toMatchObject({date:"2026-12-11",result:null,meal:null});
 });
 it("does not query employees for inaccessible templates",async()=>{
  const {service,prisma}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce(null);
  await expect(service.report(user,"hidden",{month:"2026-12"})).rejects.toThrow("Không tìm thấy");
  expect(prisma.employee.findMany).not.toHaveBeenCalled();
 });
});

describe("AT-26 template report operations",()=>{
 beforeEach(()=>jest.useFakeTimers().setSystemTime(new Date("2026-12-09T10:00:00+07:00")));
 afterEach(()=>jest.useRealTimers());
 it("never starts a job for a template the caller may only view",async()=>{
  const {service,recalc}=setup();
  await expect(service.recalculate(user,"t","2026-12","all")).rejects.toThrow("Chỉ người tạo");
  expect(recalc.request).not.toHaveBeenCalled();
 });
 it("intersects manage scope, read scope, viewers and template membership before queuing or auditing",async()=>{
  const {service,prisma,recalc}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,createdById:"u"});
  recalc.request.mockResolvedValueOnce({id:"j",status:"completed"} as never);
  const result=await service.recalculate(user,"t","2026-12","all");
  expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{AND:expect.arrayContaining([{id:{in:["e"]}},{id:{in:["e","outside"]}}])}}));
  expect(recalc.request).toHaveBeenCalledWith({from:"2026-12-01",to:"2026-12-31",employeeIds:["e"],reason:"manual",overtimeReportFormula:"=WORKHOUR",requestedById:"u"});
  expect((prisma as unknown as {auditLog:{create:jest.Mock}}).auditLog.create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({action:"attendance_template.recalculate",entityId:"t",afterValue:{month:"2026-12",from:"2026-12-01",to:"2026-12-31",employeeIds:["e"],jobId:"j"}})}));
  expect(result.count).toBe(1);
 });
 it("adds partially computed people, ignoring future dates and skipping complete people",async()=>{
  const {service,prisma,recalc}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValue({...fixture,createdById:"u"});
  expect((await service.recalculate(user,"t","2026-12","missing")).count).toBe(1);
  expect(recalc.request).toHaveBeenCalledWith(expect.objectContaining({employeeIds:["e"]}));
  prisma.attendanceDay.findMany.mockResolvedValueOnce(Array.from({length:9},(_,i)=>({employeeId:"e",workDate:new Date(Date.UTC(2026,11,i+1))})));
  expect(await service.recalculate(user,"t","2026-12","missing")).toEqual({count:0,job:null});
  expect(recalc.request).toHaveBeenCalledTimes(1);
 });
 it("refuses a cycle overlapping any locked calendar month",async()=>{
  const {service,prisma,recalc}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,createdById:"u"});
  (prisma as unknown as {attendancePeriod:{findMany:jest.Mock}}).attendancePeriod.findMany.mockResolvedValueOnce([{month:"2026-12"}]);
  await expect(service.recalculate(user,"t","2026-12","all")).rejects.toThrow("đã chốt");
  expect(recalc.request).not.toHaveBeenCalled();
 });
 it("does not return formulas, employee IDs or unrelated periods in the history response",async()=>{
  const {service,prisma}=setup();
  const audit=(prisma as unknown as {auditLog:{findMany:jest.Mock}}).auditLog.findMany;
  audit.mockResolvedValueOnce([{id:"a",action:"attendance_template.recalculate",createdAt:new Date("2026-12-11"),employee:{fullName:"QA"},afterValue:{employeeIds:["SECRET"]}}]);
  const result=await service.history(user,"t","2026-12");
  expect(result.items[0]).toMatchObject({actor:"QA",label:"đã yêu cầu tính lại bảng công"});
  expect(JSON.stringify(result)).not.toContain("SECRET");
  expect(audit).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({entityId:"t",OR:expect.arrayContaining([{afterValue:{path:["month"],equals:"2026-12"}}])})}));
 });
});

describe("template persistence and derived columns",()=>{
 beforeEach(()=>jest.useFakeTimers().setSystemTime(new Date("2026-12-09T10:00:00+07:00")));
 afterEach(()=>jest.useRealTimers());
 const formula={scope:"MONTH",kind:"column",key:"TOTAL_MINUTES",label:"Tổng phút",expression:"SUM(DATES!WORKMINUTE)",result:"number",company:true,personal:false,description:""};
 const input:AttendanceTemplateDto={name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:"2026-12-01",effectiveTo:null,subjectMode:"list",matchMode:"and",employeeIds:["e"],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:[],mealShiftFormula:"0",mealOvertimeFormula:"0",description:""};
 it("preserves newer configuration when an older client updates the template",async()=>{
  const {service,prisma}=setup();
  const before={...fixture,createdById:"u",formulaRows:[formula],displayColumns:["departmentFull"],viewerRules:[{employeeId:"e",mode:"department"}],includeSecondary:true,calculationFrom:null,updatedAt:new Date()};
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce(before);
  const update=jest.fn().mockResolvedValue(before),audit=jest.fn();prisma.$transaction.mockImplementation(async fn=>fn({...prisma,attendanceTemplate:{update},auditLog:{create:audit}}));
  await service.update(user,"t",{...input,viewerIds:["e"]});
  expect(update.mock.calls[0][0].data).toMatchObject({formulaRows:[formula],displayColumns:["departmentFull"],viewerRules:[{employeeId:"e",mode:"department"}],includeSecondary:true});
  expect(audit).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({action:"attendance_template.update"})}));
 });
 it("calculates a real month column and does not expose a company-only value in a self report",async()=>{
  const {service,prisma,scopes}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValue({...fixture,formulaRows:[formula]});
  let report=await service.report(user,"t",{month:"2026-12"},false,true);
  expect(report.formulaColumns).toEqual([]);expect(report.items[0].formulaValues).toEqual({});
  report=await service.report(user,"t",{month:"2026-12"});
  expect(report.items[0].formulaValues).toEqual({TOTAL_MINUTES:480});
  scopes.resolve.mockResolvedValue({level:"company"});
  report=await service.report(user,"t",{month:"2026-12"});
  expect(report.items[0].formulaValues).toEqual({TOTAL_MINUTES:480});
 });
 it.each([
  {department:"d",assigned:false,expected:26},
  {department:"outside",assigned:false,expected:0},
  {department:"outside",assigned:true,expected:3}
 ])("Trial 594: mid-month exit, group $department, assigned $assigned gives $expected standard days",async({department,assigned,expected})=>{
  const {service,prisma,calculation}=setup();
  const rule={mode:"custom",expression:"=TOTAL_DAY - TOTAL_SUNDAY-1",departmentIds:[department],positionIds:[]};
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,literalCells:true,standardRules:[rule]});
  const [employee]=await prisma.employee.findMany();
  prisma.employee.findMany.mockResolvedValue([{...employee,endDate:new Date("2026-12-17")}]);
  calculation.getPolicy.mockResolvedValue({defaultShiftId:"s",workWeekdays:[1,2,3,4,5],timesheetDisplay:"shift_units"});
  const slot={employeeIds:["e"],date:"2026-12-16",slots:{fixed:["half","other"]}};
  const plan={id:"p",updatedAt:new Date(),scope:{level:"company"},config:{from:"2026-12-01",mode:"fixed",conditions:[],rows:[slot]}};
  Object.assign(prisma,{
   department:{findMany:jest.fn().mockResolvedValue([{id:department,name:"QA"}])},
   shift:{findMany:jest.fn().mockResolvedValue(["s","half","other"].map(id=>({id,type:"flexible",workUnits:id==="s"?1:0.5,requiredMinutes:id==="s"?480:240})))},
   shiftAssignmentPlan:{findMany:jest.fn().mockResolvedValue(assigned?[plan]:[])},
   shiftAssignment:{findMany:jest.fn().mockResolvedValue(assigned?[15,17,18].map(day=>({date:new Date("2026-12-"+day),employeeId:"e",shiftId:day===15?null:"s"})):[])}
  });
  const report=await service.report(user,"t",{month:"2026-12"});
  expect(report.items[0].aggregates.standardUnits).toBe(expected);
  if(department==="outside")expect(report.items[0].aggregates.standardHours).toBe(assigned?16:0);
 });
 it("does not turn 13 default weekdays into STANDARD_WORKDAY for an unmatched leaver",async()=>{
  const {service,prisma,calculation}=setup();
  const [employee]=await prisma.employee.findMany();
  prisma.employee.findMany.mockResolvedValue([{...employee,endDate:new Date("2026-12-17")}]);
  calculation.getPolicy.mockResolvedValue({defaultShiftId:"s",workWeekdays:[1,2,3,4,5],timesheetDisplay:"shift_units"});
  Object.assign(prisma,{shift:{findMany:jest.fn().mockResolvedValue([{id:"s",type:"flexible",workUnits:1,requiredMinutes:480}])}});
  const formulaRows=[{scope:"MONTH",kind:"column",key:"QA_STANDARD",label:"QA",expression:"=STANDARD_WORKDAY",result:"number",company:true,personal:true,description:""}];
  const base={...fixture,literalCells:true,displayColumns:["scheduledShiftCount"],formulaRows};
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...base,standardRules:[{mode:"custom",expression:"=TOTAL_DAY-TOTAL_SUNDAY-1",departmentIds:["other"],positionIds:[]}]});
  const report=await service.report(user,"t",{month:"2026-12"});
  expect(report.items[0].aggregates).toMatchObject({scheduledShiftCount:13,standardUnits:0,standardHours:0});
  expect(report.items[0].formulaValues).toMatchObject({QA_STANDARD:0});
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...base,standardRules:[]});
  const legacy=await service.report(user,"t",{month:"2026-12"});
  expect(legacy.items[0].aggregates.standardUnits).toBe(13);
 });
 it("counts actual scheduled shifts for the selected people, including an explicit day off",async()=>{
  const {service,prisma,calculation}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,standardRules:[{mode:"scheduled_shifts",expression:"",departmentIds:[],positionIds:[]}]});
  Object.assign(calculation,{getPolicy:jest.fn().mockResolvedValue({defaultShiftId:"s",workWeekdays:[1,2,3,4,5]})});
  const assignments=jest.fn().mockResolvedValue([{employeeId:"e",date:new Date("2026-12-01"),shiftId:null,updatedAt:new Date()}]);
  Object.assign(prisma,{shiftAssignment:{findMany:assignments},holiday:{findMany:jest.fn().mockResolvedValue([])}});
  const report=await service.report(user,"t",{month:"2026-12"});
  expect(report.items[0].aggregates.standardUnits).toBe(22);
  expect(assignments).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({employeeId:{in:["e"]}})}));
 });
 it("updates every status and writes audits in one serializable transaction",async()=>{
  const {service,prisma}=setup();prisma.attendanceTemplate.findFirst.mockResolvedValue({...fixture,createdById:"u"});
  const update=jest.fn().mockImplementation(async args=>({...fixture,...args.data})),audit=jest.fn();
  prisma.$transaction.mockImplementation(async fn=>fn({...prisma,attendanceTemplate:{update},auditLog:{create:audit}}));
  await service.setStatus(user,["a","b","a"],false);
  expect(update).toHaveBeenCalledTimes(2);expect(audit).toHaveBeenCalledTimes(2);
  expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function),{isolationLevel:"Serializable"});
 });
 it("does not return a failed save after a downstream recalculation error",async()=>{
  const {service,prisma,recalc}=setup();
  const saved={...fixture,createdById:"u",calculationFrom:"2026-12"};
  const create=jest.fn().mockResolvedValue(saved);prisma.$transaction.mockImplementation(async fn=>fn({...prisma,attendanceTemplate:{create},auditLog:{create:jest.fn()}}));
  recalc.request.mockRejectedValue(new Error("queue database unavailable"));
  await expect(service.create(user,{...input,calculationFrom:"2026-12"})).resolves.toEqual(saved);
  expect(create).toHaveBeenCalledTimes(1);expect(recalc.request).toHaveBeenCalledWith(expect.objectContaining({from:"2026-12-01",to:"2026-12-09",employeeIds:["e"]}));
 });
});

describe("template viewer modes and atomic status",()=>{
 beforeEach(()=>jest.useFakeTimers().setSystemTime(new Date("2026-12-09T10:00:00+07:00")));
 afterEach(()=>jest.useRealTimers());
 it("narrows a shared viewer to their department without replacing their permission scope",async()=>{
  const {service,prisma}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,viewerRules:[{employeeId:"e",mode:"department"}]});
  Object.assign(prisma.employee,{findUnique:jest.fn().mockResolvedValue({departmentId:"d1"})});
  await service.report(user,"t",{month:"2026-12"});
  expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{AND:expect.arrayContaining([{id:{in:["e"]}},{departmentId:{in:["d1"]}}])}}));
 });
 it("does not begin a status transaction if any selected template is not editable",async()=>{
  const {service,prisma}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,createdById:"u"}).mockResolvedValueOnce(fixture);
  await expect(service.setStatus(user,["own","other"],false)).rejects.toThrow("Chỉ người tạo");
  expect(prisma.$transaction).not.toHaveBeenCalled();
 });
 it("adds effective secondary departments inside the existing report scope",async()=>{
  const {service,prisma}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,subjectMode:"criteria",departmentIds:["d2"],includeSecondary:true});
  await service.report(user,"t",{month:"2026-12"});
  const args=prisma.employee.findMany.mock.calls[0][0] as {where:{AND:unknown[]}};
  expect(args.where.AND).toContainEqual({id:{in:["e"]}});
  expect(JSON.stringify(args.where)).toContain("payrollSecondaryAssignments");
  expect(JSON.stringify(args.where)).toContain('"startsOn":{"lte":"2026-12-31T00:00:00.000Z"}');
 });
});

describe("template report settings",()=>{
 beforeEach(()=>jest.useFakeTimers().setSystemTime(new Date("2026-12-09T10:00:00+07:00")));
 afterEach(()=>jest.useRealTimers());
 it("displays hours including approved overtime without changing actual work",async()=>{
  const {service,prisma}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,displayMode:"hours_total",roundingStep:0.25});
  prisma.attendanceDay.findMany.mockResolvedValueOnce([{employeeId:"e",workDate:new Date("2026-12-01"),shiftId:"s",workedMinutes:480,workUnits:0.9,paidLeaveUnits:0,overtimeMinutes:90,lateMinutes:0,earlyMinutes:0,status:"on_time",flags:[],policySnapshot:null}]);
  const report=await service.report(user,"t",{month:"2026-12"});
  expect(report.items[0].cells[0]).toMatchObject({displayValue:9.5,result:{workUnits:0.9,overtimeMinutes:90}});
  expect(report.items[0].totalUnits).toBe(0.946875);
 });
 it("splits organization history into disjoint date ranges",async()=>{
  const {service,prisma}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,splitMode:"organization"});
  Object.assign(prisma,{employeeWorkHistory:{findMany:jest.fn().mockResolvedValue([{employeeId:"e",kind:"transfer",effectiveDate:new Date("2026-12-05"),before:{department:{id:"old",name:"Old"}},after:{department:{id:"d",name:"QA"}}}])}});
  const report=await service.report(user,"t",{month:"2026-12"});
  expect(report.total).toBe(1);expect(report.items).toHaveLength(2);
  expect(report.items[0]).toMatchObject({segment:{from:"2026-12-01",to:"2026-12-04"},employee:{department:{id:"old"}},totalUnits:1});
  expect(report.items[1]).toMatchObject({segment:{from:"2026-12-05",to:"2026-12-31"},employee:{department:{id:"d"}},totalUnits:0});
  expect(report.items.flatMap(row=>row.cells.map(c=>c.date))).toEqual(report.dates);
 });
 it("AT-61 exposes full-cycle totals alongside each segment's own hours and workdays",async()=>{
  const {service,prisma}=setup();
  const formulaRows=["TOTAL_CAL_WORKHOUR","TOTAL_CAL_WORKDAY"].map((expression,i)=>({
   scope:"MONTH",kind:"column",key:"CYCLE_"+i,label:expression,expression,result:"number",company:true,personal:true,description:""
  }));
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,splitMode:"organization",formulaRows});
  Object.assign(prisma,{employeeWorkHistory:{findMany:jest.fn().mockResolvedValue([{employeeId:"e",kind:"transfer",effectiveDate:new Date("2026-12-05"),before:{department:{id:"old",name:"Old"}},after:{department:{id:"d",name:"QA"}}}])},
   shift:{findMany:jest.fn().mockResolvedValue([{id:"s",type:"fixed",workUnits:1,startMinute:480,endMinute:1020,breakStartMinute:720,breakEndMinute:780,segments:null}])}});
  prisma.attendanceDay.findMany.mockResolvedValueOnce([480,240].map((workedMinutes,i)=>({employeeId:"e",workDate:new Date(i?"2026-12-06":"2026-12-01"),shiftId:"s",workedMinutes,workUnits:workedMinutes/480,paidLeaveUnits:0,overtimeMinutes:0,lateMinutes:0,earlyMinutes:0,status:"on_time",flags:[],policySnapshot:null})));
  const report=await service.report(user,"t",{month:"2026-12"});
  expect(report.items.map(r=>r.totalUnits)).toEqual([1,0.5]);
  expect(report.items.map(r=>r.formulaValues)).toEqual(Array(2).fill({CYCLE_0:12,CYCLE_1:1.5}));
 });
 it("counts annual overtime by employee and year without altering the source",async()=>{
  const {service,prisma}=setup();
  Object.assign(prisma,{overtimeOpening:{findMany:jest.fn().mockResolvedValue([])}});
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,overtimeAnnualLimit:200});
  prisma.attendanceDay.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{employeeId:"e",workDate:new Date("2026-05-01"),overtimeMinutes:12060}]);
  const report=await service.report(user,"t",{month:"2026-12"});
  expect(report.items[0].overtimeIssues).toEqual(["2026: 201 giờ tăng ca đã tính đến kỳ, vượt ngưỡng 200 giờ."]);
  expect(prisma.attendanceDay.findMany).toHaveBeenLastCalledWith(expect.objectContaining({where:expect.objectContaining({employeeId:{in:["e"]},workDate:{gte:new Date("2026-01-01"),lte:new Date("2026-12-09")}})}));
 });
});

describe("expanded column catalog and criteria form persistence",()=>{
 beforeEach(()=>jest.useFakeTimers().setSystemTime(new Date("2026-12-09T10:00:00+07:00")));
 afterEach(()=>jest.useRealTimers());
 it("exposes workplace from in-period contract and organization from real ancestry",async()=>{
  const {service,prisma}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,displayColumns:["company","branch","departmentDetail","workplace","overtimeUnits"]});
  prisma.department.findMany.mockResolvedValueOnce([{id:"company",code:"CO",name:"Company",parentId:null,permissionStructure:"company"},{id:"b",code:"B",name:"Branch",parentId:"company",permissionStructure:"branch"},{id:"d",code:"D",name:"QA",parentId:"b",permissionStructure:"department"}]);
  Object.assign(prisma,{contract:{findMany:jest.fn().mockResolvedValue([{employeeId:"e",startDate:new Date("2026-01-01"),endDate:null,terminatedAt:null,workplaceId:"wp",appendices:[]}])},workplace:{findMany:jest.fn().mockResolvedValue([{id:"wp",name:"Office QA"}])},shift:{findMany:jest.fn().mockResolvedValue([{id:"s",type:"fixed",startMinute:480,endMinute:1020,breakStartMinute:720,breakEndMinute:780,workUnits:1}])}});
  prisma.attendanceDay.findMany.mockResolvedValueOnce([{employeeId:"e",workDate:new Date("2026-12-01"),shiftId:"s",workedMinutes:480,workUnits:1,paidLeaveUnits:0,overtimeMinutes:120,lateMinutes:0,earlyMinutes:0,status:"on_time",flags:[],policySnapshot:null}]);
  const report=await service.report(user,"t",{month:"2026-12"});
  expect(report.items[0]).toMatchObject({company:"Company",branch:"Branch",departmentDetail:"D · QA",workplace:"Office QA",aggregates:{overtimeUnits:0.25}});
 });
 it("persists sanitized groups and settings while refusing an out-of-scope filter",async()=>{
  const {service,prisma,scopes}=setup();scopes.resolve.mockResolvedValue({level:"company"});
  const create=jest.fn().mockResolvedValue(fixture),audit=jest.fn();prisma.$transaction.mockImplementation(async fn=>fn({...prisma,attendanceTemplate:{create},auditLog:{create:audit}}));
  const input:AttendanceTemplateDto={name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:"2026-12-01",subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:[],mealShiftFormula:"0",mealOvertimeFormula:"0",description:"",roundingStep:0.25,displayMode:"hours_total",reportNote:"QA",criteriaGroups:[{conditions:[{field:"department",operator:"in",ids:["d","d"]}]}]};
  await service.create(user,input);
  expect(create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({criteriaGroups:[{conditions:[{field:"department",operator:"in",ids:["d"]}]}],roundingStep:0.25,displayMode:"hours_total",reportNote:"QA"})}));
  expect(audit).toHaveBeenCalled();
  await expect(service.create(user,{...input,criteriaGroups:[{conditions:[{field:"department",operator:"in",ids:["outside"]}]}]})).rejects.toThrow("Nhóm điều kiện không hợp lệ");
 });
});

describe("expanded employee filter scope and persistence",()=>{
  it("returns filter values from scoped people without exposing unrelated profile or manager data",async()=>{
    const {service,prisma}=setup();
    prisma.employee.findMany.mockResolvedValueOnce([{id:"e",code:"E",fullName:"QA",department:{id:"d",name:"QA",businessUnit:"Office",departmentType:"group"},position:null,jobTitle:null,managerId:"outside",status:"active",attendanceCode:"001",startDate:new Date("2026-01-01"),createdAt:new Date("2026-11-30T18:00:00Z")}]);
    const result=await service.options(user);
    expect(result.people[0]).toMatchObject({id:"e",filterValues:{manager:null,status:["WORKING","active"],attendanceCode:"001",businessUnit:"Office",startDate:"2026-01-01",createdAt:"2026-12-01"}});
    expect(result.people[0].filterLabels.manager).toBeNull();
    expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{id:{in:["e"]}}}));
  });
  it("persists relative date and text conditions and refuses incompatible validators",async()=>{
    const {service,prisma,scopes}=setup();scopes.resolve.mockResolvedValue({level:"company"});
    const create=jest.fn().mockResolvedValue(fixture);prisma.$transaction.mockImplementation(async fn=>fn({...prisma,attendanceTemplate:{create},auditLog:{create:jest.fn()}}));
    const input:AttendanceTemplateDto={name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:"2026-12-01",subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:[],mealShiftFormula:"0",mealOvertimeFormula:"0",description:"",criteriaGroups:[{conditions:[{field:"code",operator:"contains",ids:[" HL "]},{field:"startDate",operator:"current_year",ids:[]},{field:"endDate",operator:"between",ids:["2026-12-31","2026-12-31"]}]}]};
    await service.create(user,input);
    expect(create.mock.calls[0][0].data.criteriaGroups).toEqual([{conditions:[{field:"code",operator:"contains",ids:["HL"]},{field:"startDate",operator:"current_year",ids:[]},{field:"endDate",operator:"between",ids:["2026-12-31","2026-12-31"]}]}]);
    await expect(service.create(user,{...input,criteriaGroups:[{conditions:[{field:"manager",operator:"in",ids:["outside"]}]}]})).rejects.toThrow("Nhóm điều kiện không hợp lệ");
    await expect(service.create(user,{...input,criteriaGroups:[{conditions:[{field:"status",operator:"contains",ids:["active"]}]}]})).rejects.toThrow("Nhóm điều kiện không hợp lệ");
  });
});


describe("AT-36 configuration membership",()=>{
 it("opens inactive future templates without requiring attendance results",async()=>{
  const {service,prisma}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,active:false,effectiveFrom:new Date("2027-01-01")});
  const result=await service.people(user,"t",{month:"2027-01",page:2,limit:10,q:"QA",sort:"fullName",order:"asc"});
  expect(result).toMatchObject({page:2,limit:10,total:1});
  const where=prisma.employee.findMany.mock.calls[0][0] as unknown as {where:{AND:unknown[]};skip:number;take:number;orderBy:unknown[]};
  expect(where).toMatchObject({skip:10,take:10,orderBy:[{fullName:"asc"},{id:"asc"}]});
  expect(where.where.AND).toEqual(expect.arrayContaining([{id:{in:["e"]}},{id:{in:["e","outside"]}},{OR:[{code:{contains:"QA",mode:"insensitive"}},{fullName:{contains:"QA",mode:"insensitive"}}]}]));
  expect(JSON.stringify(where)).not.toContain("startDate");
  expect(prisma.attendanceDay.findMany).not.toHaveBeenCalled();
 });
 it("does not resolve membership for inaccessible configuration",async()=>{
  const {service,prisma}=setup();prisma.attendanceTemplate.findFirst.mockResolvedValueOnce(null);
  await expect(service.people(user,"hidden",{month:"2026-12"})).rejects.toThrow("Không tìm thấy");
  expect(prisma.employee.findMany).not.toHaveBeenCalled();
 });
});

describe("personal reports always calculate exactly the authenticated employee",()=>{
 it("does not inherit an administrator or manager's wider employee scope",async()=>{
  const {service,prisma,scopes}=setup();
  scopes.resolve.mockResolvedValue({level:"company"} as never);
  await service.report(user,"t",{month:"2026-12",limit:1},false,true);
  expect(scopes.resolve).not.toHaveBeenCalled();
  expect(scopes.employeeWhere).toHaveBeenCalledWith({level:"self",departmentIds:[],employeeIds:["e"]});
  expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{AND:expect.arrayContaining([{id:{in:["e"]}},{id:{in:["e","outside"]}}])},take:1}));
 });
});

describe("AT-26 full-cycle standard on split attendance rows",()=>{
 it.each(["cycle_sunday_adjustment","start_sunday","end_sunday","custom"])("keeps %s as a cycle denominator without inventing prorating",async mode=>{
  const {service,prisma}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,splitMode:"organization",standardRules:[{mode,expression:mode==="custom"?"=TOTAL_DAY-TOTAL_SUNDAY":mode==="cycle_sunday_adjustment"?"1":"",departmentIds:[],positionIds:[]}]});
  Object.assign(prisma,{employeeWorkHistory:{findMany:jest.fn().mockResolvedValue([{employeeId:"e",kind:"transfer",effectiveDate:new Date("2026-12-05"),before:{department:{id:"old",name:"Old"}},after:{department:{id:"d",name:"QA"}}}])}});
  const result=await service.report(user,"t",{month:"2026-12"});
  expect(result.items).toHaveLength(2);
  expect(result.items.map(row=>row.aggregates.standardUnits)).toEqual(mode==="cycle_sunday_adjustment"?[26,26]:[27,27]);
  expect(result.items.flatMap(row=>row.formulaIssues)).toEqual([]);
  expect(result.items.map(row=>row.cells.length)).toEqual([4,27]);
 });
 it("separates different standard groups using the actual cycle schedule and keeps per-row shift counts",async()=>{
  const {service,prisma,calculation}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...fixture,splitModes:["standard"],displayColumns:["scheduledShiftCount"],standardRules:[{mode:"scheduled_shifts",expression:"",departmentIds:["old"],positionIds:[]},{mode:"custom",expression:"26",departmentIds:["d"],positionIds:[]}]});
  calculation.getPolicy.mockResolvedValue({defaultShiftId:"s",timesheetDisplay:"shift_units",workWeekdays:[1,2,3,4,5]} as never);
  Object.assign(prisma,{employeeWorkHistory:{findMany:jest.fn().mockResolvedValue([{employeeId:"e",kind:"transfer",effectiveDate:new Date("2026-12-05"),before:{department:{id:"old",name:"Old"}},after:{department:{id:"d",name:"QA"}}}])},shift:{findMany:jest.fn().mockResolvedValue([{id:"s",workUnits:1,startMinute:480,endMinute:1020,breakStartMinute:720,breakEndMinute:780,requiredMinutes:480}])}});
  const result=await service.report(user,"t",{month:"2026-12"});
  expect(result.items).toHaveLength(2);
  expect(result.items.map(row=>row.aggregates.standardUnits)).toEqual([23,26]);
  expect(result.items.map(row=>row.aggregates.scheduledShiftCount)).toEqual([4,19]);
 });
});
it("cleans legacy description and note HTML at the read boundary before any client renders the template",async()=>{
 const {service,prisma}=setup();
 prisma.attendanceTemplate.findFirst.mockResolvedValue({...fixture,description:'<p><em>Mô tả</em></p><script>alert(1)</script>',reportNote:'<p><strong>Ghi chú</strong></p><img src=x onerror=alert(1)>'} as never);
 const detail=await service.detail(user,"t");expect(detail.reportNote).toBe('<p><strong>Ghi chú</strong></p>');
 expect(detail.description).toBe('<p><em>Mô tả</em></p>');
});


describe("AT-26 HR filter access at options, save and detail",()=>{
 it("does not load profile JSON or reveal HR fields to an attendance-only account",async()=>{
  const {service,prisma}=setup();
  const result=await service.options(user);
  expect(result.filterFields).not.toContain("hrBirthDate");expect(result.people[0].filterValues).not.toHaveProperty("hrBirthDate");
  expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({select:expect.objectContaining({profileData:false})}));
  prisma.attendanceTemplate.findFirst.mockResolvedValue({...fixture,createdById:"u",hrFilters:true,criteriaGroups:[{conditions:[{field:"hrBirthDate",operator:"empty",ids:[]}]}]} as never);
  await expect(service.detail(user,"t")).rejects.toThrow("Không tìm thấy");
 });
 it("marks direct and indirect HR conditions as restricted and refuses a narrower or revoked HR grant",async()=>{
  const {service,prisma,scopes}=setup();scopes.resolve.mockResolvedValue({level:"company"});
  scopes.grantsFor.mockResolvedValue([{key:"employees.department.manage",scope:"company"}] as never);
  const create=jest.fn().mockResolvedValue(fixture);prisma.$transaction.mockImplementation(async fn=>fn({...prisma,attendanceTemplate:{create},auditLog:{create:jest.fn()}}));
  const input={name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:"2026-12-01",subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:[],mealShiftFormula:"0",mealOvertimeFormula:"0",description:""};
  for(const condition of [{field:"hrBirthDate",operator:"empty",ids:[]},{field:"currentDate",operator:"gte",ids:["hrBirthDate","+","0"]},{field:"hrDigitalContract",operator:"in",ids:["0"]},{field:"hrDigitalContract",operator:"in",ids:["1"]}]){
   await service.create(user,{...input,criteriaGroups:[{conditions:[condition]}],hrFilters:false} as never);
   expect(create).toHaveBeenLastCalledWith(expect.objectContaining({data:expect.objectContaining({hrFilters:true})}));
  }
  for(const grants of [[{key:"employees.department.manage",scope:"department"}],[]]){
   scopes.grantsFor.mockResolvedValue(grants as never);
   await expect(service.create(user,{...input,criteriaGroups:[{conditions:[{field:"hrBirthDate",operator:"empty",ids:[]}]}]} as never)).rejects.toThrow("quyền đọc nhân sự");
  }
 });
});

it("reads legacy constants and standards without rewriting storage or changing literal-mode templates",()=>{
 const original={literalCells:false,formulaRows:[{kind:"constant",expression:"2+3"},{kind:"constant",expression:"=4"},{kind:"column",expression:"1+1"}],standardRules:[{mode:"custom",expression:"20+2"}]};
 const normalized=readTemplateCells(original);
 expect(normalized.formulaRows.map(row=>row.expression)).toEqual(["=2+3","=4","1+1"]);
 expect(normalized.standardRules[0].expression).toBe("=20+2");
 expect(original.formulaRows[0].expression).toBe("2+3");
 expect(readTemplateCells(normalized)).toEqual(normalized);
 const literal={...original,literalCells:true};
 expect(readTemplateCells(literal)).toBe(literal);
});

it("returns the same department for Trial DEPART_DEEP0 and the full name",async()=>{
 const {service,prisma}=setup();
 prisma.department.findMany.mockResolvedValue([{id:"d",name:"QA",parentId:null}]);
 const formulaRows=["DEPART_DEEP0","DEPARTMENT_DEEP0"].map((label,index)=>({scope:"MONTH",kind:"constant",key:"QA_"+index,label,expression:"="+label,result:"text",personal:true,company:true,description:""}));
 prisma.attendanceTemplate.findFirst.mockResolvedValue({...fixture,literalCells:true,formulaRows});
 const report=await service.report(user,"t",{month:"2026-12"});
 expect(report.items[0].formulaValues).toMatchObject({QA_0:"QA",QA_1:"QA"});
});

it("reads the winning mobile plan and its assigned category in the day and shift formulas",async()=>{
 const {service,prisma}=setup();
 const date="2026-12-01";
 jest.useFakeTimers().setSystemTime(new Date("2026-12-09T10:00:00+07:00"));
 try{
  const formulaRows=['SUM(DATES!IS_SHIFT_TRANSFER)','SUMIFS(SHIFTS!WORKDAY,SHIFTS!SHIFT_TYPE,"Ca kíp")'].map((expression,i)=>({
   scope:"MONTH",kind:"column",key:"QA_"+i,label:"QA",result:"number",expression,company:true,personal:true,description:""
  }));
  prisma.attendanceTemplate.findFirst.mockResolvedValue({...fixture,formulaRows} as never);
  Object.assign(prisma,{shiftAssignmentPlan:{findMany:jest.fn().mockResolvedValue([{
    id:"p",title:"QA",updatedAt:new Date("2026-12-01"),scope:{level:"company"},config:{from:date,kind:"mobile",mode:"fixed",category:"rotating",
      conditions:[],rows:[{date,employeeIds:["e"],slots:{fixed:["s"]}}]}
  }])}});
  const get=async()=>(await service.report(user,"t",{month:"2026-12"})).items[0].formulaValues;
  expect(await get()).toMatchObject({QA_0:1,QA_1:1});
  Object.assign(prisma,{shiftAssignment:{findMany:jest.fn().mockResolvedValue([{employeeId:"e",date:new Date(date),shiftId:"s",updatedAt:new Date("2026-12-02")}])}});
  expect(await get()).toMatchObject({QA_0:0,QA_1:0});
 }finally{jest.useRealTimers()}
});

it("AT-26 accepts all three gender options before a matching profile exists and rejects unknown IDs",async()=>{
  const {service,prisma,scopes}=setup();scopes.resolve.mockResolvedValue({level:"company"});
  scopes.grantsFor.mockResolvedValue([{key:"employees.department.manage",scope:"company"}] as never);
  const create=jest.fn().mockResolvedValue(fixture);prisma.$transaction.mockImplementation(async fn=>fn({...prisma,attendanceTemplate:{create},auditLog:{create:jest.fn()}}));
  const input={name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:"2026-12-01",subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:[],mealShiftFormula:"0",mealOvertimeFormula:"0",description:""};
  const save=(ids:string[])=>service.create(user,{...input,criteriaGroups:[{conditions:[{field:"hrGender",operator:"in",ids}]}]} as never);
  await save(["female","male","other"]);
  expect(create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({hrFilters:true})}));
  await expect(save(["male","unknown"])).rejects.toThrow("Nhóm điều kiện không hợp lệ");
  expect(create).toHaveBeenCalledTimes(1);
});
it.each([
 ["hrMaritalStatus",["single","married","divorced"]],["hrMilitaryStatus",["completed","pending","exempted"]],
 ["hrGeneralEducation",["1/12","12/12"]],["hrHighestEducation",["university","master","vocational-college"]]
] as const)("AT-26 validates %s without requiring an existing employee",async(field,values)=>{
  const {service,prisma,scopes}=setup();scopes.resolve.mockResolvedValue({level:"company"});
  scopes.grantsFor.mockResolvedValue([{key:"employees.department.manage",scope:"company"}] as never);
  const create=jest.fn().mockResolvedValue(fixture);prisma.$transaction.mockImplementation(async fn=>fn({...prisma,attendanceTemplate:{create},auditLog:{create:jest.fn()}}));
  const input={name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:"2026-12-01",subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:[],mealShiftFormula:"0",mealOvertimeFormula:"0",description:""};
  const save=(ids:readonly string[])=>service.create(user,{...input,criteriaGroups:[{conditions:[{field,operator:"in",ids}]}]} as never);
  await save(values);
  await expect(save([...values,"unknown"])).rejects.toThrow("Nhóm điều kiện không hợp lệ");
  expect(create).toHaveBeenCalledTimes(1);
});

it.each([undefined,"t"])("intersects the export target with employee read scope for board %s",async templateId=>{
  const {prisma,service}=setup();
  prisma.employee.findMany.mockResolvedValue([]);
  await expect(service.calculationFile(user,{employeeId:"outside",month:"2026-12",templateId}))
    .rejects.toMatchObject({status:404});
  expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where:{AND:expect.arrayContaining([{id:"outside"},{id:{in:["e"]}}])},take:1
  }));
});

it("refuses to export changed values or new members against a locked snapshot",async()=>{
  const {prisma,service}=setup();
  const {evaluateTemplateFormulas}=await import("./attendance-template-formulas");
  const item={employee:{id:"e",code:"QA",fullName:"An"},cells:[],totalUnits:1,formulaTotals:{},formulaValues:{}};
  const report={items:[item],template:{formulaRows:[]}};
  jest.spyOn(service,"report").mockImplementation(async(_user,_id,_query,_all,_personal,file)=>{
    evaluateTemplateFormulas([],[],[],undefined,{},new Map(),trace=>file!.capture(trace,"Asia/Ho_Chi_Minh"));
    return report as never;
  });
  const period=jest.fn(),audit=jest.fn();
  Object.assign(prisma,{attendanceTemplatePeriod:{findUnique:period},auditLog:{create:audit}});
  const request={employeeId:"e",templateId:"t",month:"2026-12"};
  period.mockResolvedValue({lockedAt:new Date(),employeeIds:["e"],snapshot:{...report,items:[{...item,totalUnits:2}]}});
  await expect(service.calculationFile(user,request)).rejects.toMatchObject({status:409});
  period.mockResolvedValue({lockedAt:new Date(),employeeIds:["e"],snapshot:{...report,items:[item,{...item,segment:{from:"2026-12-04"},totalUnits:4.75}]}});
  await expect(service.calculationFile(user,request)).rejects.toMatchObject({status:409});
  period.mockResolvedValue({lockedAt:new Date(),employeeIds:[],snapshot:report});
  await expect(service.calculationFile(user,request)).rejects.toMatchObject({status:409});
  expect(audit).not.toHaveBeenCalled();
  period.mockResolvedValue({lockedAt:new Date(),employeeIds:["e"],snapshot:report});
  await expect(service.calculationFile(user,request)).resolves.toMatchObject({filename:"[QA]An.xlsx"});
  expect(audit).toHaveBeenCalledTimes(1);
});

describe("AT-71 timesheet navigation", () => {
  const company = { ...fixture, id: "company", name: "Bảng công toàn bộ công ty" };
  const month = "2026-12";

  function navigationSetup(templates: object[], value: unknown) {
    const { service, prisma } = setup();
    const findUnique = jest.fn().mockResolvedValue({ value });
    Object.assign(prisma, { userPreference: { findUnique } });
    prisma.attendanceTemplate.findMany.mockResolvedValue(templates);
    return { service, prisma, findUnique };
  }

  it("remembers a different board per account even beyond the list page size", async () => {
    const rows = Array.from({ length: 60 }, (_, i) => ({ ...fixture, id: "t" + i }));
    const { service, prisma, findUnique } = navigationSetup([company, ...rows], null);
    findUnique.mockImplementation(({ where }) => Promise.resolve({
      value: { templateId: where.accountId_scope.accountId === "u" ? "t59" : "t1" }
    }));
    const result = await service.navigation(user, month);
    expect(result.templateId).toBe("t59");
    expect(result.items).toHaveLength(61);
    expect(result.items[0]).toEqual({ id: "company", name: company.name });
    expect((await service.navigation({ ...user, account: { ...user.account!, id: "v" } }, month)).templateId).toBe("t1");
    expect(findUnique).toHaveBeenCalledWith({
      where: { accountId_scope: { accountId: "u", scope: "attendance.timesheet.last-template" } },
      select: { value: true }
    });
    expect(prisma.attendanceTemplate.findFirst).not.toHaveBeenCalled();
  });

  it("intersects user and group permissions with active templates and rejects stale IDs", async () => {
    const { service, prisma } = navigationSetup([fixture, company], { templateId: "revoked" });
    expect((await service.navigation(user, month)).templateId).toBe(company.id);
    expect(prisma.attendanceTemplate.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { AND: [{ AND: [
        { OR: [{ createdById: "u" }, { viewerIds: { has: "e" } }] },
        { hrFilters: false }, { customFilters: false }, { accessRestrictions: { none: { kind: "salary" } } }
      ] }, { active: true }] }
    }));
  });

  it("honours cross-month cycles, skips expired and future boards, and never returns restricted HR criteria", async () => {
    const { service } = navigationSetup([
      { ...fixture, id: "expired", effectiveTo: new Date("2026-11-30") },
      { ...fixture, id: "restricted", criteriaGroups: [{ conditions: [{ field: "hrAgeYears" }] }] },
      { ...fixture, id: "future", effectiveFrom: new Date("2027-01-01") },
      { ...fixture, id: "cross", fromDay: 26, toDay: 25, endNextMonth: true, effectiveFrom: new Date("2027-01-02") }
    ], { templateId: "expired" });
    expect(await service.navigation(user, month)).toEqual({ templateId: "cross", items: [{ id: "cross", name: "QA" }] });
  });

  it("keeps the system template after a rename and uses a configured company board on existing installations", async () => {
    const renamed = { ...fixture, id: COMPANY_ATTENDANCE_TEMPLATE_ID, name: "Đã đổi" };
    const first = navigationSetup([fixture, company, renamed], { templateId: 42 });
    expect((await first.service.navigation(user, month)).templateId).toBe(renamed.id);
    const legacy = navigationSetup([fixture, { ...company, name: "  BẢNG  CÔNG toàn bộ công ty ".normalize("NFD") }], null);
    expect((await legacy.service.navigation(user, month)).templateId).toBe(company.id);
  });

  it("attributes only the bootstrap action to the system, leaving later edits with their own author", async () => {
    const seeded = { ...company, id: COMPANY_ATTENDANCE_TEMPLATE_ID, createdById: "system" };
    const { service, prisma } = navigationSetup([seeded], null);
    prisma.attendanceTemplate.findFirst.mockResolvedValue(seeded);
    const audit = (prisma as unknown as { auditLog: { findMany: jest.Mock } }).auditLog.findMany;
    audit.mockResolvedValue([
      { id: "edit", action: "attendance_template.update", createdAt: new Date(), employee: { fullName: "QA" } },
      { id: "create", action: "attendance_template.create", createdAt: new Date(), employee: null }
    ]);
    const listed = await service.list(user, { status: "active" });
    expect(listed.items[0].creatorName).toBe("Hệ thống");
    const history = await service.history(user, seeded.id, month);
    expect(history.items.map(item => item.actor)).toEqual(["QA", "Hệ thống"]);
  });

  it("does not synthesize a board when none is visible", async () => {
    const { service } = navigationSetup([], { templateId: "inaccessible" });
    expect(await service.navigation(user, month)).toEqual({ templateId: null, items: [] });
  });
});

it("returns the hidden daily fine once without exposing hidden columns or changing work", async () => {
  const { service, prisma } = setup();
  const fine = { scope: "SHIFTS", kind: "formula", key: "CAL_FINE_LATE", label: "Đi muộn",
    expression: "=LATE_MINUTE*2000", result: "number", company: false, personal: false, description: "" };
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({ ...fixture, formulaRows: [
    fine, { ...fine, scope: "DATES", expression: "=SUMIFS(SHIFTS!CAL_FINE_LATE,SHIFTS!DATE,DATE)" },
    { ...fine, key: "PRIVATE_COLUMN", kind: "column", expression: "=123" }
  ] });
  prisma.attendanceDay.findMany.mockResolvedValueOnce([16, 0].map((lateMinutes, index) => ({
    employeeId: "e", workDate: new Date(Date.UTC(2026, 11, index + 1)), shiftId: "s",
    workedMinutes: 480 - lateMinutes, workUnits: lateMinutes ? 0.97 : 1, paidLeaveUnits: 0, overtimeMinutes: 0,
    lateMinutes, earlyMinutes: 0, status: lateMinutes ? "late" : "on_time", flags: [], policySnapshot: null
  })));
  const report = await service.report(user, "t", { month: "2026-12" });
  const [late, onTime] = report.items[0].cells;
  expect(report.formulaColumns).toEqual([]);
  expect(late.formulaValues).not.toHaveProperty("SHIFTS!PRIVATE_COLUMN");
  expect(late.formulaValues).not.toHaveProperty("DATES!CAL_FINE_LATE");
  expect(late.result?.workUnits).toBe(0.97);
  expect(late.penalties).toEqual([{ key: "CAL_FINE_LATE", label: "Tiền phạt đi muộn", unit: "₫", amount: 32000 }]);
  expect(onTime.penalties?.[0].amount).toBe(0);
});

describe("AT-27 Trial 591 — absence fines during an open shift", () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(new Date("2026-12-25T11:24:46+07:00")));
  afterEach(() => jest.useRealTimers());

  it.each([
    { configured: true, checkedIn: false, today: 200000, total: 3800000 },
    { configured: true, checkedIn: true, today: 0, total: 3600000 },
    { configured: false, checkedIn: false, today: undefined, total: 0 }
  ])("reports configured=$configured, checkedIn=$checkedIn", async ({ configured, checkedIn, today, total }) => {
    const { service, prisma } = setup();
    const shift = {
      id: "s", code: "JGA", type: "fixed" as const, startMinute: 480, endMinute: 1020,
      breakStartMinute: 720, breakEndMinute: 780, requiredMinutes: 480, workUnits: 1, segments: null
    };
    const fine = {
      scope: "SHIFTS", kind: "formula", key: "CAL_FINE_LEAVE_NOREASON", label: "Tiền phạt nghỉ không lý do",
      expression: "=LEAVE_NOREASON*200000", result: "number", company: false, personal: false, description: ""
    };
    prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({
      ...fixture, displayColumns: ["absentDays"], formulaRows: configured ? [fine] : []
    });
    Object.assign(prisma, { shift: { findMany: jest.fn().mockResolvedValue([shift]) } });
    // Include the next Monday in storage to check the report's cutoff independently.
    const weekdays = Array.from({ length: 28 }, (_, i) => new Date(Date.UTC(2026, 11, i + 1)))
      .filter(date => date.getUTCDay() > 0 && date.getUTCDay() < 6);
    prisma.attendanceDay.findMany.mockResolvedValueOnce(weekdays.map(workDate => {
      const punches = checkedIn && workDate.getUTCDate() === 25 ? [new Date("2026-12-25T08:00:00+07:00")] : [];
      const day = calculateDay({
        workDate: workDate.toISOString().slice(0, 10), shift, punches, holiday: null,
        policy: {
          timezone: "Asia/Ho_Chi_Minh", lateGraceMinutes: 0, earlyGraceMinutes: 0, lateCountMode: "full",
          missingPunchMode: "pending", punchWindowBeforeMinutes: 240, punchWindowAfterMinutes: 240,
          roundingMinutes: 0, punchPairing: "first_last", overnightAttribution: "shift_start",
          workUnitMode: "actual", workUnitRoundingHundredths: 1, outsideShiftMode: "record",
          holidayPaid: true, lateEarlyUnit: "minute"
        }
      })!;
      return { ...day, employeeId: "e", workDate, policySnapshot: null };
    }));

    const { items: [row] } = await service.report(user, "t", { month: "2026-12" });
    expect(row.formulaIssues).toEqual([]);
    const penalty = (date: string) => row.cells.find(cell => cell.date === date)?.penalties
      ?.find(item => item.key === fine.key)?.amount;
    expect(penalty("2026-12-24")).toBe(configured ? 200000 : undefined);
    expect(penalty("2026-12-25")).toBe(today);
    expect(penalty("2026-12-28")).toBeUndefined();
    expect(row.summary.absentDays).toContainEqual({ label: "Tiền phạt", value: total });
  });
});

describe("AT-27 Trial 592 — two successive punch updates", () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(new Date("2026-12-25T11:37:12+07:00")));
  afterEach(() => jest.useRealTimers());

  it("keeps old fines while queued and removes only the corrected day's fine once computed", async () => {
    const { service, prisma } = setup();
    prisma.attendanceTemplate.findFirst.mockResolvedValue({
      ...fixture, effectiveFrom: new Date("2026-12-24"), displayColumns: ["dates", "absentDays"],
      formulaRows: [{ scope: "SHIFTS", kind: "formula", key: "CAL_FINE_LEAVE_NOREASON",
        label: "Tiền phạt nghỉ không lý do", expression: "=LEAVE_NOREASON*200000",
        result: "number", company: false, personal: false, description: "" }]
    });
    Object.assign(prisma, { shift: { findMany: jest.fn().mockResolvedValue([{
      id: "s", type: "fixed", startMinute: 480, endMinute: 1020, breakStartMinute: 720,
      breakEndMinute: 780, workUnits: 1, segments: null
    }]) } });
    const job = { reason: "hand_punch", employeeIds: ["e"], from: new Date("2026-12-24"), to: new Date("2026-12-25") };
    const read = async (status: string[], waiting: boolean, expected: number[]) => {
      prisma.attendanceRecalcJob.findMany.mockResolvedValue(waiting ? [job] : [{ ...job, employeeIds: ["outside"] }]);
      prisma.attendanceDay.findMany.mockResolvedValue(status.map((value, i) => ({
        employeeId: "e", workDate: new Date("2026-12-" + (24 + i)), shiftId: "s", status: value,
        workedMinutes: value === "on_time" ? 480 : 0, workUnits: value === "on_time" ? 1 : 0,
        paidLeaveUnits: 0, overtimeMinutes: 0, lateMinutes: 0, earlyMinutes: 0, flags: [], policySnapshot: null
      })));
      const report = await service.report(user, "t", { month: "2026-12" });
      expect(report.recalculatingPunches).toBe(waiting);
      if (waiting) expect(report.progress).toBe(0);
      const row = report.items[0];
      expect(row.cells.filter(cell => cell.result).map(cell => cell.penalties?.[0]?.amount)).toEqual(expected);
      expect(row.summary.absentDays[0].value).toBe(expected[0] + expected[1]);
    };
    await read(["absent", "absent"], true, [200000, 200000]);
    await read(["absent", "missing_checkout"], false, [200000, 0]);
    await read(["absent", "missing_checkout"], true, [200000, 0]);
    await read(["on_time", "missing_checkout"], false, [0, 0]);
  });
});

describe("AT-26 standard targets after catalog deletion",()=>{
 const standard={mode:"custom" as const,expression:"=TOTAL_DAY - TOTAL_SUNDAY-1",departmentIds:["gone-d","d"],positionIds:["gone-p"]};
 const stored={...fixture,createdById:"u",literalCells:true,standardRules:[standard]};
 const input={...fixture,employeeIds:["e"],effectiveFrom:"2026-12-01",formulaRows:[]} as unknown as AttendanceTemplateDto;
 const clean={...standard,departmentIds:["d"],positionIds:[]};
 function withCatalog(){
  const ctx=setup();
  const {prisma}=ctx;
  prisma.attendanceTemplate.findFirst.mockResolvedValue(stored);
  prisma.department.findMany.mockResolvedValue([{id:"d",name:"QA"}]);
  const positions=jest.fn().mockResolvedValue([]);
  const update=jest.fn().mockImplementation(({data})=>({...stored,...data}));
  const audit=jest.fn();
  Object.assign(prisma,{jobPosition:{findMany:positions}});
  prisma.$transaction.mockImplementation(run=>run({...prisma,attendanceTemplate:{update},auditLog:{create:audit}}));
  return {...ctx,positions,update,audit};
 }
 it("removes only missing IDs in detail, list and report without changing stored rules or granting the whole group on read",async()=>{
  const {service,prisma,positions,update}=withCatalog();
  const detail=await service.detail(user,"t");
  expect(detail.standardRules).toEqual([clean]);
  expect(positions).toHaveBeenCalledWith({where:{id:{in:["gone-p"]}},select:{id:true}});
  positions.mockClear();
  prisma.attendanceTemplate.findMany.mockResolvedValue([stored,{...stored,id:"t2"}]);
  const list=await service.list(user,{page:1,limit:50});
  expect(list.items.map(item=>item.standardRules)).toEqual([[clean],[clean]]);
  expect(positions).toHaveBeenCalledTimes(1);
  const report=await service.report(user,"t",{month:"2026-12"});
  expect(report.template.standardRules).toEqual([clean]);
  expect(report.items[0].aggregates.standardUnits).not.toBe(26);
  expect(standard.positionIds).toEqual(["gone-p"]);
  expect(update).not.toHaveBeenCalled();
 });
 it.each([true,false])("accepts a previously stored deleted target on update (stale form %s), with an accurate audit",async stale=>{
  const {service,update,audit}=withCatalog();
  await service.update(user,"t",{...input,standardRules:stale?[standard]:undefined});
  expect(update.mock.calls[0][0].data.standardRules).toEqual([clean]);
  expect(audit.mock.calls[0][0].data).toMatchObject({beforeValue:{standardRules:[standard]},afterValue:{standardRules:[clean]}});
 });
 it("does not drop an existing archived or restricted position or let callers supply arbitrary new IDs",async()=>{
  const {service,positions,update}=withCatalog();
  positions.mockResolvedValue([{id:"gone-p"}]);
  const detail=await service.detail(user,"t");
  expect(detail.standardRules).toEqual([{...clean,positionIds:["gone-p"]}]);
  await expect(service.update(user,"t",{...input,standardRules:[standard]})).rejects.toThrow("Đối tượng công chuẩn");
  await expect(service.update(user,"t",{...input,standardRules:[{...clean,departmentIds:["new-invalid"]}]})).rejects.toThrow("Đối tượng công chuẩn");
  await expect(service.create(user,{...input,standardRules:[standard]})).rejects.toThrow("Đối tượng công chuẩn");
  expect(update).not.toHaveBeenCalled();
 });
 it("keeps all other selections and detects conflicts after the last target becomes All",async()=>{
  const {service,prisma,positions,update}=withCatalog();
  const same={...standard,departmentIds:["gone-d"],positionIds:["gone-p","keep-p"]};
  prisma.attendanceTemplate.findFirst.mockResolvedValue({...stored,standardRules:[same]});
  positions.mockResolvedValue([{id:"keep-p"}]);
  expect((await service.detail(user,"t")).standardRules).toEqual([{...same,departmentIds:[],positionIds:["keep-p"]}]);
  const all={...clean,departmentIds:[]};
  const single={...all,positionIds:["gone-p"]};
  prisma.attendanceTemplate.findFirst.mockResolvedValue({...stored,standardRules:[single,all]});
  positions.mockResolvedValue([]);
  await expect(service.update(user,"t",{...input,standardRules:[single,all]})).rejects.toThrow("trùng đối tượng");
  expect(update).not.toHaveBeenCalled();
 });
});
