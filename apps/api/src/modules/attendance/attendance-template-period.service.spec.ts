import { mealAttendanceCount } from "./attendance-meal-formula";
import { compileTemplateFormulas, evaluateTemplateFormulas } from "./attendance-template-formulas";
import {AttendanceTemplatePeriodService} from "./attendance-template-period.service";
import type {AuthenticatedUser} from "../auth/auth.types";
const actor={account:{id:"owner",employeeId:"e",adminRole:"user",effectivePermissionKeys:["permission.attendance-period.lock"]}} as unknown as AuthenticatedUser;
const template={id:"t",createdById:"owner",updatedAt:new Date("2026-12-01"),active:true,fromDay:26,toDay:25,endNextMonth:true,effectiveFrom:new Date("2026-01-01"),effectiveTo:null,subjectMode:"list",employeeIds:["e"],formulaRows:[],viewerRules:[]};
const result={template,items:[{employee:{id:"e"},formulaValues:{},cells:[],formulaIssues:[],totalUnits:2}],formulaColumns:[],total:1,page:1,limit:200,pageCount:1,from:"2026-11-26",to:"2026-12-25"};
function fixture(){
 const periods={findUnique:jest.fn().mockResolvedValue(null),upsert:jest.fn(async({create,update})=>({...create,...update,updatedAt:new Date()}))};
 const prisma={request:{findMany:jest.fn().mockResolvedValue([])},attendanceTemplatePeriod:periods,employee:{findMany:jest.fn().mockResolvedValue([{id:"e"}]),count:jest.fn().mockResolvedValue(1)},attendanceTemplate:{findUnique:jest.fn().mockResolvedValue(template),updateMany:jest.fn().mockResolvedValue({count:1})},importJob:{count:jest.fn().mockResolvedValue(0)},department:{findMany:jest.fn().mockResolvedValue([])},attendanceRecalcJob:{findMany:jest.fn().mockResolvedValue([])},attendanceDay:{aggregate:jest.fn().mockResolvedValue({_count:2,_max:{updatedAt:new Date("2026-12-01")}})},auditLog:{create:jest.fn()},$transaction:jest.fn()};
 prisma.$transaction.mockImplementation(fn=>fn(prisma));
 const templates={detail:jest.fn().mockResolvedValue(template),report:jest.fn().mockResolvedValue(result)};
 const scopes={resolve:jest.fn().mockResolvedValue({level:"company"}),employeeWhere:jest.fn().mockReturnValue({id:{in:["e"]}})};
 return {prisma,templates,scopes,service:new AttendanceTemplatePeriodService(prisma as never,templates as never,scopes as never,{contextFields:()=>({})} as never)};
}
describe("AT-26/27 closing a template cycle",()=>{
 it("freezes all pages and exact custom-cycle membership with a scoped audit",async()=>{
  const {service,prisma,templates}=fixture();
  templates.report.mockImplementation(async(_user,_id,query)=>query.page===1?{...result,total:201,pageCount:2}:{...result,items:[{...result.items[0],employee:{id:"other"}}],total:201,pageCount:2} as never);
  prisma.employee.findMany.mockResolvedValue([{id:"e"},{id:"other"}]);prisma.employee.count.mockResolvedValue(2);
  await service.change(actor,"t",{month:"2026-11",action:"lock"});
  expect(templates.report).toHaveBeenCalledTimes(2);
  expect(templates.report).toHaveBeenCalledWith(actor,"t",{month:"2026-11",page:2,limit:200},true);
  const data=prisma.attendanceTemplatePeriod.upsert.mock.calls[0][0].create;
  expect(data).toMatchObject({templateId:"t",month:"2026-11",from:new Date("2026-11-26"),to:new Date("2026-12-25"),employeeIds:["e","other"]});
  expect(data.snapshot.items.map((row:{employee:{id:string}})=>row.employee.id)).toEqual(["e","other"]);
  expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({action:"attendance_template.lock",entityId:"t",afterValue:{month:"2026-11",from:"2026-11-26",to:"2026-12-25",count:2,reason:null}})}));
 });
 it.each(["lock","requests_lock"] as const)("refuses %s when any member is outside the lock/read scope",async action=>{
  const {service,prisma,templates}=fixture();prisma.employee.count.mockResolvedValue(0);
  await expect(service.change(actor,"t",{month:"2026-11",action})).rejects.toThrow("ngoài phạm vi");
  expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();expect(templates.report).not.toHaveBeenCalled();
 });
 it("blocks a close while calculations run, or when a formula has an error",async()=>{
  const {service,prisma,templates}=fixture();prisma.attendanceRecalcJob.findMany.mockResolvedValueOnce([{employeeIds:["e"]}]);
  await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("đang tính");
  templates.report.mockResolvedValue({...result,items:[{...result.items[0],formulaIssues:["missing source"]}]} as never);
  await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("lỗi công thức");
  expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
 });
 it("rejects figures/configuration that change while the closing report is assembled",async()=>{
  const {service,prisma}=fixture();
  prisma.attendanceDay.aggregate.mockResolvedValueOnce({_count:2,_max:{updatedAt:new Date("2026-12-02")}});
  await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Dữ liệu vừa thay đổi");
  prisma.attendanceTemplate.findUnique.mockResolvedValue({...template,updatedAt:new Date("2026-12-03")});
  await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Cấu hình vừa thay đổi");
  expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
 });
 it("requests-only close neither calculates nor freezes the board",async()=>{
  const {service,prisma,templates}=fixture();
  await service.change(actor,"t",{month:"2026-11",action:"requests_lock"});
  expect(templates.report).not.toHaveBeenCalled();
  expect(prisma.attendanceTemplatePeriod.upsert.mock.calls[0][0].create).toMatchObject({employeeIds:["e"],requestsLockedById:"owner",requestsLockedAt:expect.any(Date)});
  expect(prisma.attendanceTemplatePeriod.upsert.mock.calls[0][0].create.snapshot).toBeUndefined();
 });
 it("requires an unlock reason and records it without recalculating",async()=>{
  const {service,prisma,templates}=fixture();
  prisma.attendanceTemplatePeriod.findUnique.mockResolvedValue({templateId:"t",month:"2026-11",employeeIds:["e"],lockedAt:new Date(),updatedAt:new Date("2026-12-01")} as never);
  await expect(service.change(actor,"t",{month:"2026-11",action:"unlock"})).rejects.toThrow("lý do");
  await service.change(actor,"t",{month:"2026-11",action:"unlock",reason:"Đối chiếu chốt bổ sung"});
  expect(prisma.attendanceTemplatePeriod.upsert.mock.calls[0][0].update).toMatchObject({lockedAt:null});
  expect(templates.report).not.toHaveBeenCalled();
 });
 it("retains frozen values after raw changes and rechecks current scope before pagination",async()=>{
  const {service,prisma,templates}=fixture();
  prisma.attendanceTemplatePeriod.findUnique.mockResolvedValue({employeeIds:["e","outside"],lockedAt:new Date(),snapshot:{...result,items:[...result.items,{...result.items[0],employee:{id:"outside"},totalUnits:999}]}} as never);
  const report=await service.report(actor,"t",{month:"2026-11"});
  expect(report.items.map(row=>row.totalUnits)).toEqual([2]);expect(report.total).toBe(1);
  expect(templates.report).not.toHaveBeenCalled();
  expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{AND:expect.arrayContaining([{id:{in:["e","outside"]}},{id:{in:["e"]}}])}}));
 });
 it("AT-24 keeps the employee's own statistics out of the shared closed board",async()=>{
  const {service,prisma}=fixture();
  prisma.attendanceTemplatePeriod.findUnique.mockResolvedValue({employeeIds:["e"],lockedAt:new Date(),snapshot:{...result,items:[{...result.items[0],statistics:{CAL_FINE_LATE:12345}}]}} as never);
  expect(JSON.stringify(await service.report(actor,"t",{month:"2026-11"}))).not.toMatch(/statistics|12345/);
 });
 it("denies a viewer and an owner without period-lock permission",async()=>{
  for(const account of [{...actor.account!,id:"viewer"},{...actor.account!,effectivePermissionKeys:[]}]){
   const {service,prisma}=fixture();await expect(service.change({account} as never,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("quyền");expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
  }
 });
});

describe("closing/import interleaving",()=>{
 it("does not freeze a report while a template import is committing",async()=>{
  const {service,prisma}=fixture();prisma.importJob.count.mockResolvedValue(1);
  await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("đang import");
  expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
 });
 it("rechecks source revisions inside the transaction after locking the template",async()=>{
  const {service,prisma}=fixture();prisma.attendanceDay.aggregate.mockResolvedValueOnce({_count:2,_max:{updatedAt:new Date("2026-12-01")}}).mockResolvedValueOnce({_count:2,_max:{updatedAt:new Date("2026-12-01")}}).mockResolvedValueOnce({_count:3,_max:{updatedAt:new Date("2026-12-02")}});
  await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Dữ liệu vừa thay đổi");expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
 });
});

describe("frozen company columns do not depend on the viewer scope level",()=>{
 it("uses the company checkbox even when the caller can read only themselves",async()=>{
  const {service,prisma,scopes}=fixture();scopes.resolve.mockResolvedValue({level:"self",departmentIds:[],employeeIds:["e"]} as never);
  const formula=(key:string,company:boolean)=>({scope:"MONTH",key,kind:"column",label:key,expression:"1",result:"number",company,personal:!company,description:""});
  const formulas=[formula("COMPANY",true),formula("PERSONAL",false)];
  prisma.attendanceTemplatePeriod.findUnique.mockResolvedValue({employeeIds:["e"],lockedAt:new Date(),snapshot:{...result,template:{...template,formulaRows:formulas},formulaColumns:formulas,items:[{...result.items[0],formulaValues:{COMPANY:5,PERSONAL:9},formulaTotals:{"MONTH!COMPANY":5,"MONTH!PERSONAL":9}}]}} as never);
  const report=await service.report(actor,"t",{month:"2026-11"});expect(report.formulaColumns.map(column=>column.key)).toEqual(["COMPANY"]);expect(report.items[0].formulaValues).toEqual({COMPANY:5});expect(report.items[0].formulaTotals).toEqual({"MONTH!COMPANY":5});
 });
});
it("cleans legacy frozen note HTML without changing frozen attendance values",async()=>{
 const {service,prisma}=fixture();
 prisma.attendanceTemplatePeriod.findUnique.mockResolvedValue({employeeIds:["e"],lockedAt:new Date(),snapshot:{...result,template:{...template,description:'<p>Description</p><img src=x onerror=alert(1)>',reportNote:'<p><em>Note</em></p><script>alert(1)</script>'}}} as never);
 const report=await service.report(actor,"t",{month:"2026-11"});expect(report.template.description).toBe('<p>Description</p>');expect(report.template.reportNote).toBe('<p><em>Note</em></p>');expect(report.items[0].totalUnits).toBe(2);
});


it("ignores pending calculations for other staff and blocks global or corrupt selectors",async()=>{
 const {service,prisma}=fixture();
 prisma.attendanceRecalcJob.findMany.mockResolvedValue([{employeeIds:["outside"]}]);
 await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).resolves.toMatchObject({lockedAt:expect.any(String)});
 for(const employeeIds of [null,{bad:"e"},["outside",null]]){
  const {service,prisma}=fixture();prisma.attendanceRecalcJob.findMany.mockResolvedValue([{employeeIds}]);
  await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("đang tính");expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
 }
});

it("rejects a member added by a dynamic filter between the closing member query and report",async()=>{
 const {service,prisma,templates}=fixture();
 templates.report.mockResolvedValue({...result,items:[...result.items,{...result.items[0],employee:{id:"newly-matching"}}],total:2} as never);
 await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Đối tượng bảng công vừa thay đổi");
 expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();expect(prisma.auditLog.create).not.toHaveBeenCalled();
});

it.each(["SALARY_REAL","COMPENSATORY_ADD","FULL_CHECKINOUT"])("blocks closing when %s changes during paging",async key=>{
 const {service,templates,prisma}=fixture();
 const source=jest.fn().mockResolvedValueOnce([{id:"v1",transactions:[]}]).mockResolvedValueOnce([{id:"v2",transactions:[]}]);
 Object.assign(prisma,{automaticAttendanceRule:{findMany:source},salaryProfile:{findMany:source},leaveBalance:{findMany:source},
   adminSetting:{findUnique:async()=>({payload:{leaveTypeId:"nb",minutesPerDay:480}})}});
 const formulaRows=[{scope:"MONTH",kind:"constant",key:"CHECK_VALUE",label:"Value",expression:"="+key,result:"number",personal:false,company:true,description:""}];
 templates.detail.mockResolvedValue({...template,formulaRows} as never);
 await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Dữ liệu vừa thay đổi");
 expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
});

it("blocks closing if the annual leave policy changes after the report was read",async()=>{
 const {service,templates,prisma}=fixture();
 Object.assign(prisma,{leavePolicySettings:{findUnique:jest.fn().mockResolvedValueOnce({revision:1}).mockResolvedValue({revision:2})},
   leaveBalance:{findMany:async()=>[]}});
 const formulaRows=[{scope:"MONTH",kind:"constant",key:"REMAIN",label:"Phép",expression:"=FURLOUGH_CLOSED",result:"number",personal:false,company:true,description:""}];
 templates.detail.mockResolvedValue({...template,formulaRows} as never);
 await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Dữ liệu vừa thay đổi");
 expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
});

it("blocks a close when a paid day before the cycle changes while reading yearly overtime",async()=>{
 const {service,templates,prisma}=fixture();
 const findMany=jest.fn().mockResolvedValueOnce([{id:"old",updatedAt:new Date("2026-10-01")}]).mockResolvedValue([]);
 Object.assign(prisma.attendanceDay,{findMany});
 Object.assign(prisma,{overtimeOpening:{findMany:jest.fn().mockResolvedValue([])}});
 const formulaRows=[{scope:"MONTH",kind:"constant",key:"REMAIN",label:"Còn lại",expression:"=OVERTIME_YEAR_HOUR_REMAIN",result:"number",personal:false,company:true,description:""}];
 templates.detail.mockResolvedValue({...template,formulaRows} as never);
 await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Dữ liệu vừa thay đổi");
 expect(findMany).toHaveBeenCalledWith(expect.objectContaining({where:{employeeId:{in:["e"]},overtimeMinutes:{gt:0},workDate:{gte:new Date("2026-01-01"),lt:new Date("2026-11-26")}}}));
 expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
});

it("blocks a lock when an approved trip changes during calculation of an indirect total",async()=>{
 const {service,templates,prisma}=fixture();
 prisma.request.findMany.mockResolvedValueOnce([{id:"trip",version:1}]).mockResolvedValue([{id:"trip",version:2}]);
 const formulaRows=[{scope:"MONTH",kind:"constant",key:"CHECK_TOTAL",label:"Tổng",expression:"=SUM(DATES!CAL_WORKHOUR)",result:"number",personal:false,company:true,description:""}];
 templates.detail.mockResolvedValue({...template,formulaRows} as never);
 await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Dữ liệu vừa thay đổi");
 expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
});

it("Trial 566 refuses a lock if the approved trips change, even with no custom formula",async()=>{
 const {service,prisma}=fixture();
 prisma.request.findMany.mockResolvedValueOnce([{id:"trip",version:1}]).mockResolvedValue([{id:"trip",version:2}]);
 await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Dữ liệu vừa thay đổi");
 expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
});

it("rejects a company split policy change during closing on inherited templates",async()=>{
 const {service,prisma,templates}=fixture();
 templates.detail.mockResolvedValue({...template,splitMode:"default",splitModes:[]} as never);
 const findUnique=jest.fn().mockResolvedValueOnce({timesheetSplit:[]}).mockResolvedValue({timesheetSplit:["salary"]});
 Object.assign(prisma,{attendancePolicy:{findUnique},salaryProfile:{findMany:jest.fn().mockResolvedValue([])}});
 await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Dữ liệu vừa thay đổi");
 expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
});

it("blocks an inherited position salary split if the salary changes during closing",async()=>{
 const {service,prisma,templates}=fixture();
 templates.detail.mockResolvedValue({...template,splitMode:"default",splitModes:[]} as never);
 const findUnique=jest.fn().mockResolvedValue({timesheetSplit:["position_salary"]});
 const findMany=jest.fn().mockResolvedValueOnce([{id:"v1"}]).mockResolvedValue([{id:"v2"}]);
 Object.assign(prisma,{attendancePolicy:{findUnique},salaryProfile:{findMany}});
 await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Dữ liệu vừa thay đổi");
 expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
});

it.each(["shiftAssignment","shiftAssignmentPlan"])("does not seal stale shift categories if %s changes",async source=>{
 const {service,prisma,templates}=fixture();
 templates.detail.mockResolvedValue({...template,splitMode:"default",splitModes:[]} as never);
 Object.assign(prisma,{
   attendancePolicy:{findUnique:jest.fn().mockResolvedValue({timesheetSplit:["shift_type"]})},
   shiftAssignment:{findMany:jest.fn().mockResolvedValue([])},shiftAssignmentPlan:{findMany:jest.fn().mockResolvedValue([])},
   [source]:{findMany:jest.fn().mockResolvedValueOnce([{id:"before"}]).mockResolvedValue([{id:"after"}])}
 });
 await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Dữ liệu vừa thay đổi");
 expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
});

it("Trial 578 checks the live supervisor grant before returning frozen figures",async()=>{
  const {service,prisma,templates}=fixture();
  const role="@supervisor:d";
  templates.detail.mockResolvedValue({...template,viewerIds:[role],viewerRules:[{employeeId:role,mode:"all"}]});
  prisma.attendanceTemplatePeriod.findUnique.mockResolvedValue({employeeIds:["e"],lockedAt:new Date(),snapshot:result});
  const department={id:"d",name:"QA",parentId:null,permissionStructure:"department"};
  const viewer={account:{...actor.account,accountStatus:"active"}} as AuthenticatedUser;
  Object.assign(prisma.employee,{findUnique:async()=>({id:"e",departmentId:"d",positionId:"p",status:"active",
    department:{status:"active"},position:{status:"active"},userAccount:{id:"owner",accountStatus:"active"}})});
  for(const [principal,visible] of [["@positionRelative:p:department",false],["@position:p",true],["e",true]] as const){
    prisma.department.findMany.mockResolvedValueOnce([department])
      .mockResolvedValueOnce([{...department,supervisorsConfigured:true,supervisorIds:[principal]}]);
    if(!visible)prisma.department.findMany.mockResolvedValueOnce([department]);
    prisma.employee.findMany.mockResolvedValueOnce(visible?[{id:"e"}]:[]);
    const report=await service.report(viewer,"t",{month:"2026-11",shared:"1"});
    expect(prisma.employee.findMany.mock.calls.at(-1)?.[0].where.AND[2]).toEqual(visible?{}:{id:{in:[]}});
    expect(report.items.map(row=>row.totalUnits)).toEqual(visible?[2]:[]);
  }
  expect(templates.report).not.toHaveBeenCalled();
});

it("AT-60 rejects replacing an opening while the period is being sealed",async()=>{
 const {service,templates,prisma}=fixture();
 const formulaRows=[{scope:"MONTH",kind:"constant",key:"REMAIN",label:"Còn lại",expression:"=OVERTIME_YEAR_HOUR_REMAIN",result:"number",personal:false,company:true,description:""}];
 templates.detail.mockResolvedValue({...template,formulaRows} as never);
 Object.assign(prisma.attendanceDay,{findMany:jest.fn().mockResolvedValue([])});
 Object.assign(prisma,{overtimeOpening:{findMany:jest.fn().mockResolvedValueOnce([{hours:[1]}]).mockResolvedValue([{hours:[2]}])}});
 await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Dữ liệu vừa thay đổi");
 expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
});

it("AT-61 rejects an effective appendix change before the period is sealed",async()=>{
 const {service,templates,prisma}=fixture();
 templates.detail.mockResolvedValue({...template,splitModes:["work_form"]} as never);
 Object.assign(prisma,{employeeWorkHistory:{findMany:jest.fn().mockResolvedValue([])},
   contract:{findMany:jest.fn().mockResolvedValueOnce([{appendices:[]}]).mockResolvedValue([{appendices:[{changes:{workMode:"remote"}}]}])}});
 await expect(service.change(actor,"t",{month:"2026-11",action:"lock"})).rejects.toThrow("Dữ liệu vừa thay đổi");
 expect(prisma.attendanceTemplatePeriod.upsert).not.toHaveBeenCalled();
});

it("AT-37 keeps the locked meal value and shift count after an attendance correction", async () => {
  const { service, prisma, templates } = fixture();
  const cell = {
    date: "2026-11-27",
    meal: { shift: 1, overtime: 0, total: 1, issue: null },
    mealCount: { planned: 2, shift: 1, overtime: 0, absent: false },
  };
  prisma.attendanceTemplatePeriod.findUnique.mockResolvedValue({
    employeeIds: ["e"], lockedAt: new Date(),
    snapshot: { ...result, items: [{ ...result.items[0], cells: [cell] }] },
  } as never);
  const report = await service.report(actor, "t", { month: "2026-11" });
  expect(report.items[0].cells).toMatchObject([cell]);
  expect(templates.report).not.toHaveBeenCalled();
});

it("AT-37 reads frozen meals until reopening the template, then reads live punches", async () => {
  const { service, prisma, templates } = fixture();
  const date = "2026-12-18";
  const reportWith = (total: number) => ({
    ...result, items: [{ ...result.items[0], cells: [{ date, meal: { total } }] }],
  });
  prisma.attendanceTemplatePeriod.findUnique.mockResolvedValueOnce({
    employeeIds: ["e"], lockedAt: new Date(), snapshot: reportWith(0),
  } as never);
  templates.report.mockResolvedValue(reportWith(1) as never);
  const query = { month: "2026-12" };
  expect((await service.report(actor, "t", query)).items[0].cells).toMatchObject([{ date, meal: { total: 0 } }]);
  expect(templates.report).not.toHaveBeenCalled();
  expect((await service.report(actor, "t", query)).items[0].cells).toMatchObject([{ date, meal: { total: 1 } }]);
});

it("AT-37 Trial 556 keeps 1|0 after punch removal until live recalculation returns 0|0", async () => {
  const { service, prisma, templates } = fixture();
  const query = { month: "2026-11" }; // The fixture cycle includes Dec 21.
  const reportWith = (shift: number) => ({
    ...result, items: [{ ...result.items[0], cells: [{
      date: "2026-12-21", meal: { total: 0 }, mealCount: { planned: 2, shift, overtime: 0 },
    }] }],
  });
  templates.report.mockResolvedValue(reportWith(1) as never);
  await service.change(actor, "t", { ...query, action: "lock" });
  const frozen = prisma.attendanceTemplatePeriod.upsert.mock.calls[0][0].create;
  prisma.attendanceTemplatePeriod.findUnique.mockResolvedValueOnce(frozen);
  templates.report.mockResolvedValue(reportWith(0) as never);
  expect((await service.report(actor, "t", query)).items[0].cells).toMatchObject(reportWith(1).items[0].cells);
  expect((await service.report(actor, "t", query)).items[0].cells).toMatchObject(reportWith(0).items[0].cells);
});

it("AT-37 Trial 588 freezes both sides of 1|1 until recalculation returns 0|0", async () => {
  const { service, prisma, templates } = fixture();
  const date = "2026-12-21";
  const compiled = compileTemplateFormulas([{
    scope: "SHIFTS", kind: "formula", key: "CAL_MEALDAY", label: "Công ăn",
    expression: "=IF(WORKHOUR>=2,1,0)", result: "number", personal: false, company: false, description: "",
  }]);
  const withMorning = (workedMinutes: number) => {
    const am = { shiftId: "am", workedMinutes, workUnits: workedMinutes ? 0.5 : 0, paidLeaveUnits: 0,
      lateMinutes: 0, earlyMinutes: 0, status: workedMinutes ? "present" : "absent" };
    const pm = { ...am, shiftId: "pm", workedMinutes: 0, workUnits: 0, status: "absent" };
    const source = { ...am, overtimeMinutes: 0, flags: ["multiple_shifts"], policySnapshot: { shiftParts: [am, pm] } };
    const { days, issues } = evaluateTemplateFormulas(compiled, [{ date, source }], [date]);
    expect(issues).toEqual([]);
    const cell = { date, meal: days[0].meal, mealCount: mealAttendanceCount(source) };
    return { ...result, items: [{ ...result.items[0], cells: [cell] }] };
  };
  const query = { month: "2026-11" }; // The fixture ends on Dec 25.
  templates.report.mockResolvedValue(withMorning(240) as never);
  await service.change(actor, "t", { ...query, action: "lock" });
  prisma.attendanceTemplatePeriod.findUnique.mockResolvedValueOnce(prisma.attendanceTemplatePeriod.upsert.mock.calls[0][0].create);
  templates.report.mockResolvedValue(withMorning(0) as never);
  for (const count of [1, 0]) {
    const report = await service.report(actor, "t", query);
    expect(report.items[0].cells).toMatchObject([{
      date, mealCount: { planned: 2, shift: count }, meal: { shift: count, total: count },
    }]);
  }
});

it("reads penalties from a frozen day before hiding columns, without using live formulas", async () => {
  const { service, prisma, templates } = fixture();
  const cell = { date: "2026-11-24", result: { id: "day" }, formulaValues: {
    "SHIFTS!CAL_FINE_LATE": "12000 | 20000", "DATES!CAL_FINE_LATE": 25000,
    "SHIFTS!CAL_WORKDAY_SOON": "0.25 | 0.5", "SHIFTS!HIDDEN": 123
  } };
  prisma.attendanceTemplatePeriod.findUnique.mockResolvedValue({
    employeeIds: ["e"], lockedAt: new Date(),
    snapshot: { ...result, items: [{ ...result.items[0], cells: [cell] }] }
  } as never);
  const report = await service.report(actor, "t", { month: "2026-11" });
  expect(templates.report).not.toHaveBeenCalled();
  expect(report.items[0].cells[0].formulaValues).toEqual({});
  expect(report.items[0].cells[0].penalties).toEqual([
    { key: "CAL_FINE_LATE", label: "Tiền phạt đi muộn", amount: 25000, unit: "₫" },
    { key: "CAL_WORKDAY_SOON", label: "Công phạt về sớm", amount: 0.75, unit: "công" }
  ]);
});
