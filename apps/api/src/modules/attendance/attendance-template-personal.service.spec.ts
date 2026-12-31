import {AttendanceTemplatePersonalService,projectPersonalTemplate} from "./attendance-template-personal.service";
import type {AuthenticatedUser} from "../auth/auth.types";
const actor={account:{id:"account",employeeId:"self",adminRole:"user",effectivePermissionKeys:[]}} as unknown as AuthenticatedUser;
const formula=(key:string,personal:boolean)=>({scope:"MONTH",kind:"column",key,label:key,expression:"1",result:"number",personal,company:!personal,description:""});
const template={id:"t",name:"Own",active:true,createdById:"not-self",employeeIds:["self","SECRET"],viewerIds:["SECRET"],subjectMode:"list",matchMode:"and",departmentIds:[],positionIds:[],jobTitleIds:[],fromDay:26,toDay:25,endNextMonth:true,effectiveFrom:new Date("2026-01-01"),effectiveTo:null,formulaRows:[formula("PERSONAL",true),formula("COMPANY",false)]};
const report={template,display:"work_shift",personalDisplay:"hours_shift",from:"2026-11-26",to:"2026-12-25",dates:["2026-12-01"],items:[{employee:{id:"self"},segment:null,totalUnits:1,aggregates:{standardUnits:26,workedHours:8},formulaValues:{PERSONAL:8,COMPANY:999},formulaTotals:{"MONTH!PERSONAL":8,"MONTH!COMPANY":999},formulaIssues:[],cells:[{date:"2026-12-01",result:{id:"day"},displayValue:1,personalDisplayValue:8,formulaValues:{"MONTH!COMPANY":999}}]},{employee:{id:"OTHER_SECRET"},totalUnits:999,cells:[]}]};
function setup(){
 const prisma={attendanceTemplate:{findMany:jest.fn().mockResolvedValue([template]),findFirst:jest.fn().mockResolvedValue(template)},employee:{count:jest.fn().mockResolvedValue(1)},attendanceTemplatePeriod:{findMany:jest.fn().mockResolvedValue([]),findUnique:jest.fn().mockResolvedValue(null)}};
 const templates={report:jest.fn().mockResolvedValue(report)},calculation={getPolicy:jest.fn().mockResolvedValue({timezone:"Asia/Ho_Chi_Minh",personalTimesheetMonths:0})};
 return {prisma,templates,calculation,service:new AttendanceTemplatePersonalService(prisma as never,templates as never,calculation as never)};
}
describe("AT-26/27 own template reports",()=>{
 it("allows a participant without administrative read permission and projects only their personal columns",async()=>{
  const {service,templates}=setup();const result=await service.report(actor,"t","2026-11");
  expect(templates.report).toHaveBeenCalledWith(actor,"t",{month:"2026-11",limit:1,page:1},false,true);
  expect(result.rows).toHaveLength(1);expect(result.columns.map(column=>column.key)).toEqual(["PERSONAL"]);
  expect(result.rows[0].formulaValues).toEqual({PERSONAL:8});expect(result.rows[0].formulaTotals).toEqual({"MONTH!PERSONAL":8});
  expect(result.rows[0].cells[0].displayValue).toBe(8);expect(result.display).toBe("hours_shift");
  expect(JSON.stringify(result)).not.toMatch(/SECRET|999|COMPANY|employeeIds|viewerIds|expression|createdById/);
 });
 it("denies a guessed template belonging to other employees before calculating",async()=>{
  const {service,prisma,templates}=setup();prisma.employee.count.mockResolvedValue(0);
  await expect(service.report(actor,"t","2026-11")).rejects.toThrow("Không tìm thấy");expect(templates.report).not.toHaveBeenCalled();
 });
 it("lists only matching, applicable templates without exposing their configuration",async()=>{
  const {service,prisma}=setup();const result=await service.list(actor,"2026-11");
  expect(result.items).toEqual([{id:"t",name:"Own",from:"2026-11-26",to:"2026-12-25"}]);
  expect(prisma.employee.count).toHaveBeenCalledWith({where:{AND:[{id:"self"},{id:{in:["self","SECRET"]}}]}});
  prisma.employee.count.mockResolvedValue(0);expect((await service.list(actor,"2026-11")).items).toHaveLength(0);
 });
 it("uses frozen own rows and frozen membership, never a fresh company-wide report",async()=>{
  const {service,prisma,templates}=setup();prisma.attendanceTemplatePeriod.findUnique.mockResolvedValue({lockedAt:new Date("2026-12-01"),employeeIds:["self","SECRET"],snapshot:report} as never);
  const result=await service.report(actor,"t","2026-11");expect(result.rows[0].totalUnits).toBe(1);expect(result.lockedAt).toBe("2026-12-01T00:00:00.000Z");expect(templates.report).not.toHaveBeenCalled();expect(prisma.employee.count).not.toHaveBeenCalled();
 });
 it("applies the personal view limit to the template period, including a cross-month cycle",async()=>{
  jest.useFakeTimers().setSystemTime(new Date("2026-12-11T10:00:00+07:00"));
  try{
   const {service,prisma,calculation,templates}=setup();calculation.getPolicy.mockResolvedValue({timezone:"Asia/Ho_Chi_Minh",personalTimesheetMonths:1});
   await expect(service.report(actor,"t","2026-11")).rejects.toThrow("đã chốt");expect(templates.report).not.toHaveBeenCalled();
   prisma.attendanceTemplatePeriod.findUnique.mockResolvedValue({lockedAt:new Date(),employeeIds:["self"],snapshot:report} as never);
   await expect(service.report(actor,"t","2026-11")).resolves.toMatchObject({id:"t"});
   await expect(service.report(actor,"t","2026-10")).rejects.toThrow("đã chốt");
  }finally{jest.useRealTimers();}
 });
 it("rejects an unlinked account and strips other rows even from a malformed frozen report",async()=>{
  const {service}=setup();await expect(service.report({account:{id:"account"}} as never,"t","2026-11")).rejects.toThrow("chưa gắn");
  expect(projectPersonalTemplate(report as never,"unknown",null).rows).toHaveLength(0);
 });
 it("gives each of my days its fines, live or from a closed period, and hides company columns",()=>{
  const day=(extra:object)=>({...report,items:[{...report.items[0],cells:[{...report.items[0].cells[0],...extra}]}]});
  const fine={key:"CAL_FINE_LATE",label:"Tiền phạt đi muộn",amount:48000,unit:"₫"};
  const live=projectPersonalTemplate(day({penalties:[fine],shiftFigures:{units:.5,hours:4},calculatedCore:{CAL_WORKDAY:.5,CAL_WORKHOUR:4}}) as never,"self",null).rows[0].cells[0];
  expect(live).toMatchObject({penalties:[fine],shiftFigures:{units:.5,hours:4},dayFigures:{units:.5,hours:4}});
  const closed=projectPersonalTemplate(day({formulaValues:{"DATES!CAL_FINE_LATE":48000,"MONTH!COMPANY":999}}) as never,"self",new Date()).rows[0].cells[0];
  expect(closed.penalties).toEqual([fine]);
  expect(closed.formulaValues).toEqual({});
 });
});
