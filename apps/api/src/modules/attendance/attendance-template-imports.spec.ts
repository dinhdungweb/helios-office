import {AttendanceTemplateImports,templateImportDates} from "./attendance-template-imports";
import {attendanceImportRange} from "./attendance-template-import-range";
import type {ImportHandler,TransferContext} from "../../common/import-export/import-export.types";
const template={id:"11111111-1111-4111-8111-111111111111",createdById:"u",active:true,updatedAt:new Date("2026-12-01"),fromDay:26,toDay:25,endNextMonth:true,effectiveFrom:new Date("2026-01-01"),effectiveTo:null,subjectMode:"list",employeeIds:["e"],viewerRules:[]};
const actor={account:{id:"u"}} as never;
function setup(){
 const handlers=new Map<string,ImportHandler>();
 const base={type:"attendance-workdays",title:"Import",columns:[],permissionKeys:["permission.attendance.manage"],validate:jest.fn(async(rows:{row:number;values:unknown}[])=>rows.map(row=>({row:row.row,data:row.values}))),commit:jest.fn().mockResolvedValue({days:1})};
 const prisma={userAccount:{findUnique:jest.fn().mockResolvedValue({id:"u",employee:{id:"admin"},adminRole:"system_admin",accountStatus:"active"})},attendanceTemplate:{findFirst:jest.fn().mockResolvedValue(template)},attendanceTemplatePeriod:{findFirst:jest.fn().mockResolvedValue(null)},department:{findMany:jest.fn().mockResolvedValue([])},employee:{findMany:jest.fn().mockResolvedValue([{id:"e"}])},auditLog:{create:jest.fn()}};
 const scopes={grantsFor:jest.fn().mockResolvedValue([{key:"permission.attendance.manage"}]),resolve:jest.fn().mockResolvedValue({level:"company"}),employeeWhere:jest.fn().mockReturnValue({})};
 const registry={registerImport:(handler:ImportHandler)=>handlers.set(handler.type,handler)};
 const service=new AttendanceTemplateImports(prisma as never,scopes as never,registry as never,base as never,{...base,type:"overtime"} as never,{...base,type:"fields"} as never,{...base,type:"punches"} as never,{...base,type:"logs"} as never);
 service.onApplicationBootstrap();
 const handler=handlers.get(base.type)!;
 const prepare=()=>handler.prepareOptions!({templateId:template.id,month:"2026-11",employeeIds:["outside"]},actor,null);
 const context=async():Promise<TransferContext>=>({accountId:"u",employeeId:null,scope:{level:"company"},jobId:"j",options:(await prepare())!});
 return {base,prisma,scopes,handler,prepare,context};
}
describe("AT-26 template-bound five import types",()=>{
 it("derives membership from the authorised template rather than supplied employee IDs",async()=>{
  const {prepare}=setup();
  expect(await prepare()).toEqual({attendanceTemplate:{templateId:template.id,month:"2026-11",version:template.updatedAt.toISOString(),employeeIds:["e"]}});
 });
 it("rejects normalised rows outside membership or either custom-cycle boundary",async()=>{
  const {handler,context,base}=setup(),ctx=await context();
  const rows=[{employeeId:"e",date:"2026-11-26"},{employeeId:"outside",date:"2026-12-01"},{employeeId:"e",date:"2026-11-25"},{employeeId:"e",date:"2026-12-26"},{employeeId:"e",days:[{date:"2026-12-25"}]}].map((values,index)=>({row:index+2,values}));
  const result=await handler.validate(rows as never,ctx);
  expect(result.map(row=>Boolean(row.errors?.length))).toEqual([false,true,true,true,false]);
  expect(base.validate).toHaveBeenCalledWith(rows,expect.objectContaining({scope:{level:"self",departmentIds:[],employeeIds:["e"]},attendanceRange:{from:"2026-11-26",to:"2026-12-25"}}));
 });
 it("rechecks closed period, permissions and configuration before committing",async()=>{
  const {handler,context,base,prisma,scopes}=setup(),ctx=await context();
  const rows=[{row:2,data:{employeeId:"e",date:"2026-12-01"}}];
  prisma.attendanceTemplatePeriod.findFirst.mockResolvedValueOnce({month:"2026-11"} as never);
  await expect(handler.commit(rows,ctx)).rejects.toThrow("đã chốt");
  prisma.attendanceTemplate.findFirst.mockResolvedValueOnce({...template,updatedAt:new Date("2026-12-02")});
  await expect(handler.commit(rows,ctx)).rejects.toThrow("Cấu hình mẫu vừa thay đổi");
  scopes.grantsFor.mockResolvedValueOnce([]);
  await expect(handler.commit(rows,ctx)).rejects.toThrow("không còn quyền");
  expect(base.commit).not.toHaveBeenCalled();
 });
 it("commits only admitted rows with a clamped calculation cycle and template audit",async()=>{
  const {handler,context,base,prisma}=setup(),ctx=await context(),rows=[{row:2,data:{employeeId:"e",days:[{date:"2026-12-25"}]}}];
  await handler.commit(rows,ctx);
  expect(base.commit).toHaveBeenCalledWith(rows,expect.objectContaining({employeeId:"admin",attendanceRange:{from:"2026-11-26",to:"2026-12-25"}}));
  expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({entityType:"AttendanceTemplate",entityId:template.id,action:"attendance_template.import",afterValue:{month:"2026-11",type:"attendance-workdays",rows:1,jobId:"j"}})}));
  await expect(handler.commit([{row:2,data:{employeeId:"outside",date:"2026-12-01"}}],ctx)).rejects.toThrow("ngoài đối tượng");
  expect(base.commit).toHaveBeenCalledTimes(1);
 });
 it("preserves ordinary imports and normalised column mappings",async()=>{
  const {handler,base}=setup(),ctx={accountId:"u",employeeId:null,scope:{level:"company"}} as const;
  const rows=[{row:2,values:{code:"E"}}];
  expect(await handler.prepareOptions!(undefined,actor,null)).toBeNull();
  const mapping={fromRow:2,toRow:null,mapping:[{field:"code",column:"A"}]};
  expect(await handler.prepareOptions!(mapping,actor,mapping)).toEqual(mapping);
  await handler.validate(rows as never,ctx);expect(base.validate).toHaveBeenCalledWith(rows,ctx);
 });
 it("reads both grid and individual dates and clamps only template calculations",()=>{
  expect(templateImportDates({days:[{date:"2026-11-26"},{date:"2026-12-25"}]})).toEqual(["2026-11-26","2026-12-25"]);
  expect(()=>templateImportDates({days:[]})).toThrow("ngày công");
  const ctx={accountId:"u",employeeId:null,scope:{level:"company"}} as const;
  expect(attendanceImportRange(ctx,"2026-11-01","2026-12-31")).toEqual({from:"2026-11-01",to:"2026-12-31"});
  expect(attendanceImportRange({...ctx,attendanceRange:{from:"2026-11-26",to:"2026-12-25"}},"2026-11-01","2026-12-31")).toEqual({from:"2026-11-26",to:"2026-12-25"});
 });
});
