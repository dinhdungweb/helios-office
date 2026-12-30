import {ConflictException,ForbiddenException} from "@nestjs/common";
import {mergePayrollTemplateSource,payrollTemplateSourceLockedAt,payrollTemplateSourceValues,payrollTemplateSourceDays,payrollTemplateSourceSegments,capturePayrollTemplateSource,payrollAttendanceTemplateOptions,type PayrollTemplateSource} from "./payroll-attendance-template-source";
const source:PayrollTemplateSource={version:1,templateId:"t",name:"QA",month:"2026-12",lockedAt:"2026-12-31T00:00:00Z",from:"2026-12-01",to:"2026-12-02",rows:[{employeeId:"e",from:"2026-12-01",to:"2026-12-02",standardUnits:26,computed:{CAL_WORKDAY:3,CAL_WORKMINUTE_OVERTIME:120,CAL_HOUR_OVERTIME_SHIFTDAY:2},days:[1,2].map(n=>({date:`2026-12-0${n}`,workUnits:0.5,paidLeaveUnits:0,overtimeMinutes:30,workedMinutes:240,status:"present",holidayType:null,computed:{CAL_WORKDAY:n,CAL_WORKMINUTE_OVERTIME:60,HOUR_OVERTIME_SHIFTDAY:1}}))}]};
it("passes computed results and the period's standard, independent of raw units or display hours",()=>{
 expect(payrollTemplateSourceValues(source,"e",source.from,source.to,new Set(["CAL_WORKDAY","NUMBER_WORKDAY","OVERTIME_MINUTES","CAL_HOUR_OVERTIME_SHIFTDAY"]))).toEqual({CAL_WORKDAY:"3",NUMBER_WORKDAY:"26",OVERTIME_MINUTES:"120",CAL_HOUR_OVERTIME_SHIFTDAY:"2"});
 expect(payrollTemplateSourceDays(source,"e",source.from,source.to).reduce((v,day)=>v+day.workUnits,0)).toBe(1);
});
it("intersects real salary and template changes and sums daily calculations only when additive",()=>{
 const parts=payrollTemplateSourceSegments(source,"e",[{from:"2026-12-01",to:"2026-12-01",salary:"A"},{from:"2026-12-02",to:"2026-12-02",salary:"B"}]);
 expect(parts.map(part=>payrollTemplateSourceValues(source,"e",part.from,part.to,new Set(["CAL_WORKDAY"])).CAL_WORKDAY)).toEqual(["1","2"]);
 const nonAdditive=structuredClone(source);nonAdditive.rows[0].computed.CAL_WORKDAY=26;
 expect(()=>payrollTemplateSourceValues(nonAdditive,"e",parts[0].from,parts[0].to,new Set(["CAL_WORKDAY"]))).toThrow("Không thể phân bổ công thức tháng");
 expect(payrollTemplateSourceValues(nonAdditive,"e",source.from,source.to,new Set(["CAL_WORKDAY"]))).toEqual({CAL_WORKDAY:"26"});
});
it("rejects missing dates, overlapping split rows, stale computed snapshots and outsider IDs",()=>{
 expect(()=>payrollTemplateSourceDays(source,"other",source.from,source.to)).toThrow(ConflictException);
 expect(()=>payrollTemplateSourceDays({...source,rows:[...source.rows,...source.rows]},"e",source.from,source.to)).toThrow("ngày trùng");
 const legacy=structuredClone(source);legacy.rows[0].computed={};
 expect(()=>payrollTemplateSourceValues(legacy,"e",source.from,source.to,new Set(["CAL_WORKDAY"]))).toThrow("thiếu kết quả");
});
it("counts the days an open board has no result for as zero",()=>{
 const open=structuredClone(source);open.lockedAt=null;open.to="2026-12-31";open.rows[0].to="2026-12-31";
 expect(payrollTemplateSourceDays(open,"e",open.from,open.to)).toHaveLength(31);
 expect(payrollTemplateSourceValues(open,"e",open.from,open.to,new Set(["CAL_WORKDAY","WORKDAY_ON"]))).toEqual({CAL_WORKDAY:"3",WORKDAY_ON:"2"});
 expect(payrollTemplateSourceValues(open,"e","2026-12-02",open.to,new Set(["CAL_WORKDAY"]))).toEqual({CAL_WORKDAY:"2"});
 expect(()=>payrollTemplateSourceDays({...open,lockedAt:source.lockedAt},"e",open.from,open.to)).toThrow("thiếu ngày");
});
it("replaces only the recalculated people and remembers which figures were locked",()=>{
 const stored={...source,rows:[source.rows[0],{...source.rows[0],employeeId:"f"}]};
 const latest={...source,lockedAt:null,rows:["e","f","outsider"].map(employeeId=>({...source.rows[0],employeeId,computed:{CAL_WORKDAY:9}}))};
 const merged=mergePayrollTemplateSource(stored,latest,["e"]);
 expect(Object.fromEntries(merged.rows.map(row=>[row.employeeId,row.computed.CAL_WORKDAY]))).toEqual({e:9,f:3});
 expect([merged.lockedAt,payrollTemplateSourceLockedAt(merged,"e"),payrollTemplateSourceLockedAt(merged,"f")]).toEqual([null,null,source.lockedAt]);
 expect(mergePayrollTemplateSource(merged,{...latest,lockedAt:"2027-01-02T00:00:00Z"},["e","f"]).lockedAt).toBe("2027-01-02T00:00:00Z");
 expect(mergePayrollTemplateSource(stored,{...latest,rows:[]},["e"]).rows.map(row=>row.employeeId)).toEqual(["f"]);
});
it("keeps one full-cycle standard per real interval instead of summing denominators",()=>{
 const split=structuredClone(source);split.rows=[{...split.rows[0],to:"2026-12-01",days:[split.rows[0].days[0]]},{...split.rows[0],from:"2026-12-02",days:[split.rows[0].days[1]]}];
 expect(payrollTemplateSourceValues(split,"e",source.from,source.to,new Set(["NUMBER_WORKDAY"]))).toEqual({NUMBER_WORKDAY:"26"});
 split.rows[1].standardUnits=27;
 expect(()=>payrollTemplateSourceValues(split,"e",source.from,source.to,new Set(["NUMBER_WORKDAY"]))).toThrow("nhiều công chuẩn");
 expect(payrollTemplateSourceSegments(split,"e",[{from:source.from,to:source.to}])).toEqual([{from:"2026-12-01",to:"2026-12-01"},{from:"2026-12-02",to:"2026-12-02"}]);
});
it("does not offer attendance templates when payroll-only users lack attendance permission",async()=>{
 const prisma={attendanceTemplate:{findMany:jest.fn()}};
 expect(await payrollAttendanceTemplateOptions(prisma as never,{resolve:jest.fn().mockRejectedValue(new ForbiddenException())} as never,{} as never)).toEqual([]);
 expect(prisma.attendanceTemplate.findMany).not.toHaveBeenCalled();
});
it("copies only currently readable frozen members while holding the period lock",async()=>{
 const report={from:source.from,to:source.to,items:["e","outside"].map(id=>({employee:{id},segment:null,aggregates:{standardUnits:26},calculatedCore:{CAL_WORKDAY:3},cells:[]}))};
 const tx={attendanceTemplate:{findFirst:jest.fn().mockResolvedValue({id:"t",name:"QA",createdById:"admin",viewerRules:[]})},$queryRaw:jest.fn(),attendanceTemplatePeriod:{findUnique:jest.fn().mockResolvedValue({lockedAt:new Date(source.lockedAt!),from:new Date(source.from),to:new Date(source.to),snapshot:report,employeeIds:["e","outside"]})},department:{findMany:jest.fn().mockResolvedValue([])},employee:{findMany:jest.fn().mockResolvedValue([{id:"e"}])}};
 const result=await capturePayrollTemplateSource(tx as never,{resolve:jest.fn().mockResolvedValue({level:"self"}),employeeWhere:jest.fn().mockReturnValue({id:"e"})} as never,{account:{id:"admin",adminRole:"system_admin"}} as never,"t","2026-12");
 expect(result.rows.map(row=>row.employeeId)).toEqual(["e"]);expect(tx.$queryRaw).toHaveBeenCalledTimes(1);expect(result).not.toHaveProperty("template");
});
it("checks an actual attendance grant rather than trusting the scope fallback for payroll-only accounts",async()=>{
 const prisma={attendanceTemplate:{findMany:jest.fn(),findFirst:jest.fn()}};
 const scopes={grantsFor:jest.fn().mockResolvedValue([]),resolve:jest.fn().mockResolvedValue({level:"self"})};
 const user={account:{id:"payroll-only",adminRole:"user"}};
 expect(await payrollAttendanceTemplateOptions(prisma as never,scopes as never,user as never)).toEqual([]);
 await expect(capturePayrollTemplateSource(prisma as never,scopes as never,user as never,"t","2026-12")).rejects.toThrow(ForbiddenException);
 expect(prisma.attendanceTemplate.findFirst).not.toHaveBeenCalled();expect(scopes.resolve).not.toHaveBeenCalled();
});
