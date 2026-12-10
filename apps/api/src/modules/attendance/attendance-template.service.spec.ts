import {AttendanceTemplateService} from "./attendance-template.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import type {AttendanceTemplateDto} from "./attendance-template.dto";
const user={account:{id:"u",employeeId:"e",adminRole:"admin"}} as unknown as AuthenticatedUser;
const fixture={id:"t",name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:new Date("2026-12-01"),effectiveTo:null,subjectMode:"list",matchMode:"and",employeeIds:["e","outside"],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:["e"],createdById:"other",mealShiftFormula:"IF(WORKED_MINUTES >= 360,1,0)",mealOvertimeFormula:"0",description:""};
function setup(){
 const prisma={department:{findMany:jest.fn().mockResolvedValue([])},attendanceTemplate:{findFirst:jest.fn().mockResolvedValue(fixture),findMany:jest.fn().mockResolvedValue([fixture]),count:jest.fn().mockResolvedValue(1)},employee:{findMany:jest.fn().mockResolvedValue([{id:"e",code:"E",fullName:"QA",department:{id:"d",name:"QA"},position:null,jobTitle:null,departmentId:"d",positionId:null,startDate:new Date("2026-01-01"),endDate:null}]),count:jest.fn().mockResolvedValue(1)},attendanceDay:{findMany:jest.fn().mockResolvedValue([{employeeId:"e",workDate:new Date("2026-12-01"),shiftId:"s",workedMinutes:480,workUnits:1,paidLeaveUnits:0,overtimeMinutes:0,lateMinutes:0,earlyMinutes:0,status:"on_time",flags:[],policySnapshot:null}])},attendanceRecalcJob:{count:jest.fn().mockResolvedValue(0)},userAccount:{findMany:jest.fn().mockResolvedValue([])},$transaction:jest.fn()};
 const scopes={resolve:jest.fn().mockResolvedValue({level:"self"}),employeeWhere:jest.fn().mockReturnValue({id:{in:["e"]}})},audit={contextFields:jest.fn()},calculation={getPolicy:jest.fn().mockResolvedValue({timesheetDisplay:"shift_units",workWeekdays:[1,2,3,4,5]}),timezone:jest.fn().mockResolvedValue("Asia/Ho_Chi_Minh")};
 const recalc={request:jest.fn()};
 return {prisma,scopes,recalc,calculation,service:new AttendanceTemplateService(prisma as never,scopes as never,audit as never,calculation as never,recalc as never)};
}
describe("attendance template scope and report",()=>{
 beforeEach(()=>jest.useFakeTimers().setSystemTime(new Date("2026-12-09T10:00:00+07:00")));
 afterEach(()=>jest.useRealTimers());
 it("filters visible templates by subject before pagination and sorts the full result",async()=>{
  const {service,prisma}=setup();
  await service.list(user,{subjectMode:"criteria",sort:"name",order:"asc",page:2,limit:10,status:"active"});
  const base={AND:[{OR:[{createdById:"u"},{viewerIds:{has:"e"}}]},{},{subjectMode:"criteria"}]};
  expect(prisma.attendanceTemplate.findMany).toHaveBeenCalledWith({where:{AND:[base,{active:true}]},skip:10,take:10,orderBy:[{name:"asc"},{id:"asc"}]});
  expect(prisma.attendanceTemplate.count).toHaveBeenCalledWith({where:{AND:[base,{active:true}]}});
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

describe("template persistence and derived columns",()=>{
 beforeEach(()=>jest.useFakeTimers().setSystemTime(new Date("2026-12-09T10:00:00+07:00")));
 afterEach(()=>jest.useRealTimers());
 const formula={scope:"MONTH",kind:"column",key:"TOTAL_MINUTES",label:"Tổng phút",expression:"SUM(DATES!WORKMINUTE)",result:"number",company:true,personal:false,description:""};
 const input:AttendanceTemplateDto={name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:"2026-12-01",effectiveTo:null,subjectMode:"list",matchMode:"and",employeeIds:["e"],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:[],mealShiftFormula:"0",mealOvertimeFormula:"0",description:""};
 it("preserves newer configuration when an older client updates the template",async()=>{
  const {service,prisma}=setup();
  const before={...fixture,createdById:"u",formulaRows:[formula],displayColumns:["departmentFull"],viewerRules:[{employeeId:"e",mode:"department"}],includeSecondary:true,calculationFrom:null,updatedAt:new Date()};
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce(before);
  const update=jest.fn().mockResolvedValue(before),audit=jest.fn();prisma.$transaction.mockImplementation(async fn=>fn({attendanceTemplate:{update},auditLog:{create:audit}}));
  await service.update(user,"t",{...input,viewerIds:["e"]});
  expect(update.mock.calls[0][0].data).toMatchObject({formulaRows:[formula],displayColumns:["departmentFull"],viewerRules:[{employeeId:"e",mode:"department"}],includeSecondary:true});
  expect(audit).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({action:"attendance_template.update"})}));
 });
 it("calculates a real month column and does not expose a company-only value in a self report",async()=>{
  const {service,prisma,scopes}=setup();
  prisma.attendanceTemplate.findFirst.mockResolvedValue({...fixture,formulaRows:[formula]});
  let report=await service.report(user,"t",{month:"2026-12"});
  expect(report.formulaColumns).toEqual([]);expect(report.items[0].formulaValues).toEqual({});
  scopes.resolve.mockResolvedValue({level:"company"});
  report=await service.report(user,"t",{month:"2026-12"});
  expect(report.items[0].formulaValues).toEqual({TOTAL_MINUTES:480});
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
  prisma.$transaction.mockImplementation(async fn=>fn({attendanceTemplate:{update},auditLog:{create:audit}}));
  await service.setStatus(user,["a","b","a"],false);
  expect(update).toHaveBeenCalledTimes(2);expect(audit).toHaveBeenCalledTimes(2);
  expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function),{isolationLevel:"Serializable"});
 });
 it("does not return a failed save after a downstream recalculation error",async()=>{
  const {service,prisma,recalc}=setup();
  const saved={...fixture,createdById:"u",calculationFrom:"2026-12"};
  const create=jest.fn().mockResolvedValue(saved);prisma.$transaction.mockImplementation(async fn=>fn({attendanceTemplate:{create},auditLog:{create:jest.fn()}}));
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
  expect(report.items[0].totalUnits).toBe(1);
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
 it("counts annual overtime by employee and year without altering the source",async()=>{
  const {service,prisma}=setup();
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
  const create=jest.fn().mockResolvedValue(fixture),audit=jest.fn();prisma.$transaction.mockImplementation(async fn=>fn({attendanceTemplate:{create},auditLog:{create:audit}}));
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
    expect(result.people[0]).toMatchObject({id:"e",filterValues:{manager:null,status:"active",attendanceCode:"001",businessUnit:"Office",startDate:"2026-01-01",createdAt:"2026-12-01"}});
    expect(result.people[0].filterLabels.manager).toBeNull();
    expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{id:{in:["e"]}}}));
  });
  it("persists relative date and text conditions and refuses incompatible validators",async()=>{
    const {service,prisma,scopes}=setup();scopes.resolve.mockResolvedValue({level:"company"});
    const create=jest.fn().mockResolvedValue(fixture);prisma.$transaction.mockImplementation(async fn=>fn({attendanceTemplate:{create},auditLog:{create:jest.fn()}}));
    const input:AttendanceTemplateDto={name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:"2026-12-01",subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:[],mealShiftFormula:"0",mealOvertimeFormula:"0",description:"",criteriaGroups:[{conditions:[{field:"code",operator:"contains",ids:[" HL "]},{field:"startDate",operator:"current_year",ids:[]},{field:"endDate",operator:"between",ids:["2026-12-31","2026-12-31"]}]}]};
    await service.create(user,input);
    expect(create.mock.calls[0][0].data.criteriaGroups).toEqual([{conditions:[{field:"code",operator:"contains",ids:["HL"]},{field:"startDate",operator:"current_year",ids:[]},{field:"endDate",operator:"between",ids:["2026-12-31","2026-12-31"]}]}]);
    await expect(service.create(user,{...input,criteriaGroups:[{conditions:[{field:"manager",operator:"in",ids:["outside"]}]}]})).rejects.toThrow("Nhóm điều kiện không hợp lệ");
    await expect(service.create(user,{...input,criteriaGroups:[{conditions:[{field:"status",operator:"contains",ids:["active"]}]}]})).rejects.toThrow("Nhóm điều kiện không hợp lệ");
  });
});
