import * as ExcelJS from "exceljs";
import {openingCutoff,openingRows,openingTemplate,saveOpening,type OpeningInput} from "./overtime-opening";
import {overtimeLedger} from "./attendance-template-overtime-limits";
import {attendanceTerms,attendanceTermsEvent} from "../employees/attendance-terms";
import {shiftTypeTimeline,templateEmploymentDays,templateSegments,templateContractFacts} from "./attendance-template-segments";

const people=[{code:"TEST",attendanceCode:"011",id:"e"}];
const hours=[1,2,3,4,5,6,0.25,0.5,0.75,1,1.25,1.5];
const input:OpeningInput={year:"2026",month:"2026-12",cutoffMonth:"11",action:"replace"};
const opening={cutoff:"2026-11-30",hours};
async function file(...rows:unknown[][]){
  const book=new ExcelJS.Workbook();
  await book.xlsx.load(Buffer.from((await openingTemplate()).base64,"base64") as unknown as ArrayBuffer);
  const page=book.worksheets[0];
  expect(page.getCell("P2").text).toBe("Ngày lễ - ca đêm");
  rows.forEach((row,i)=>{page.getRow(i+3).values=row as ExcelJS.CellValue[];});
  return {buffer:Buffer.from(await book.xlsx.writeBuffer()),originalname:"QA.xlsx"} as Express.Multer.File;
}

it("reads from row 3, preserves decimal hours and accepts either identifier",async()=>{
  expect((await openingRows(await file([], [1,"011",null,null,...hours]),people,false)).get("e")).toEqual(hours);
  expect((await openingRows(await file([null,"test"]),people,false)).get("e")).toEqual(Array(12).fill(0));
  expect((await openingRows(await file([null,"011",null,null,-1]),people,true)).get("e")).toEqual([]);
});
it("rejects out of scope, duplicates by alias and invalid values before writing",async()=>{
  await expect(openingRows(await file([1,"other"]),people,false)).rejects.toThrow("Dòng 3");
  await expect(openingRows(await file([1,"TEST"],[2,"011"]),people,false)).rejects.toThrow("trùng");
  await expect(openingRows(await file([1,"TEST",null,null,-1]),people,false)).rejects.toThrow("E3");
});
it("checks the actual closing date of the payroll cycle",()=>{
  expect(openingCutoff(input,null,"2026-12-01").toISOString().slice(0,10)).toBe(opening.cutoff);
  expect(()=>openingCutoff(input,{endNextMonth:true,toDay:25},"2026-12-25")).toThrow("kết thúc");
  expect(openingCutoff(input,{endNextMonth:true,toDay:25},"2026-12-26").getUTCDate()).toBe(25);
  expect(()=>openingCutoff({...input,cutoffMonth:"12"},{endNextMonth:true,toDay:25},"2027-02-01")).toThrow("năm");
});
it("replaces prior logs, retains yesterday, saturates only exempt credit and resets in January",()=>{
  const day=(date:string)=>({date,planned:480,parts:[{WORKMINUTE:120,NIGHT:0}]});
  const ledger=overtimeLedger([day("2026-11-29"),day(opening.cutoff),day("2026-12-01"),day("2027-01-01")],"standard",22,"2026-12-01",opening);
  expect(ledger.yesterday("2026-12-01").OVERTIME_YESTERDAY).toBe(1);
  expect(ledger.partValues("2026-12-01",0)).toEqual({CAL_WORKHOUR_EXEMPT:1,CAL_WORKHOUR_BEYOND:1});
  expect(ledger.period("2026-12-01","2026-12-31")).toMatchObject({OVERTIME_YEAR_HOUR_BEFORE:26.25,
    OVERTIME_YEAR_HOUR_TOTAL:28.25,OVERTIME_YEAR_HOUR_EXEMPT:22,OVERTIME_YEAR_HOUR_BEYOND:6.25,OVERTIME_YEAR_HOUR_REMAIN:0,
    OVERTIME_YEAR_EXEMPT_NORMAL_LIGHT:2,OVERTIME_YEAR_BEYOND_NORMAL_LIGHT:1.25,OVERTIME_YEAR_BEYOND_HOLIDAY_NIGHT:1.5});
  expect(ledger.period("2027-01-01","2027-01-31")).toMatchObject({OVERTIME_YEAR_HOUR_TOTAL:2,OVERTIME_YEAR_HOUR_BEFORE:0});
  expect(overtimeLedger([],"standard",200,"2026-11-01",opening).period("2026-11-01",opening.cutoff).OVERTIME_YEAR_HOUR_TOTAL).toBe(0);
});
it("keeps all twelve buckets even with no overtime in the new month",()=>{
  const result=overtimeLedger([],"standard",200,"2026-12-01",opening).period("2026-12-01","2026-12-31");
  const keys=["NORMAL_LIGHT","NORMAL_NIGHT","DAYOFF_LIGHT","DAYOFF_NIGHT","HOLIDAY_LIGHT","HOLIDAY_NIGHT"];
  expect(["EXEMPT","BEYOND"].flatMap(group=>keys.map(k=>result["OVERTIME_YEAR_"+group+"_"+k]))).toEqual(hours);
  expect(result.OVERTIME_YEAR_HOUR_REMAIN).toBe(179);
});
it("limits full-year removal to current scope, checks count and lock, and audits in the same transaction",async()=>{
  const tx={attendancePeriod:{findUnique:jest.fn()},overtimeOpening:{count:jest.fn().mockResolvedValue(1),deleteMany:jest.fn()},auditLog:{create:jest.fn()}};
  const clear={...input,action:"clear" as const,confirmCount:"1"};
  const run=()=>saveOpening({$transaction:(f:(db:unknown)=>unknown)=>f(tx)} as never,clear,["e"],new Map(),null,{} as never);
  tx.attendancePeriod.findUnique.mockResolvedValueOnce({status:"locked"});
  await expect(run()).rejects.toThrow("đã chốt");
  tx.overtimeOpening.count.mockResolvedValueOnce(2);
  await expect(run()).rejects.toThrow("thay đổi");
  expect(tx.overtimeOpening.deleteMany).not.toHaveBeenCalled();
  await run();
  expect(tx.overtimeOpening.deleteMany).toHaveBeenCalledWith({where:{year:2026,employeeId:{in:["e"]}}});
  expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
});

it("AT-61 Trial 553 leaves one row for a one-day replacement, but distinguishes a lasting change",()=>{
  const days=["10","11","12"];
  expect([...shiftTypeTimeline(days,d=>[d==="11"?"Ca kíp":"Hành chính"]).values()]).toEqual(Array(3).fill("Hành chính"));
  expect([...shiftTypeTimeline(days,d=>[d==="10"?"A":"B"]).values()]).toEqual(["A","B","B"]);
});
it("AT-61 reconstructs changed fields across a future edit and a retroactive contract appendix",()=>{
  const profile=(n:number,workMode:string)=>({standardWorkdays:n,profileData:{workMode,privateNote:"private"}});
  const a=profile(26,"office"),b=profile(24,"remote"),c=profile(23,"hybrid");
  const days=["2026-12-01","2026-12-02","2026-12-03","2026-12-04"];
  const events=[{...attendanceTermsEvent(a,b)!,date:days[1]},{...attendanceTermsEvent(b,c)!,date:"2027-01-01"}];
  expect(JSON.stringify(events)).not.toContain("private");
  const states=templateEmploymentDays(days,{...attendanceTerms(c),department:{id:"a",name:"A"},position:null,jobTitle:null},events);
  const contract={id:"c",workMode:null,startDate:new Date(days[0]),endDate:null,terminatedAt:null,appendices:[
    {effectiveFrom:new Date(days[2]),effectiveTo:new Date(days[2]),changes:{workMode:"office"}}]};
  expect([...states.values()].map(s=>s.standardWorkdays)).toEqual([26,24,24,24]);
  const rows=templateSegments(days,states,["work_form","standard"],(date,state)=>({
    ...templateContractFacts([contract],date,state.workMode,days[0]),standard:String(state.standardWorkdays),salary:"",allowance:"",level:""
  }));
  expect(rows.map(r=>r.from)).toEqual(days.slice(0,3));
  expect(rows.at(-1)?.to).toBe(days[3]);
  expect(rows[0]).not.toHaveProperty("workMode");
});

it("matches the Trial 553 individual workbook MONTH B199–B220 after the 30 November import",()=>{
  const values=overtimeLedger([],"standard",200,"2026-12-01",opening).period("2026-12-01","2026-12-31");
  const parts=["NORMAL_LIGHT","NORMAL_NIGHT","DAYOFF_LIGHT","DAYOFF_NIGHT","HOLIDAY_LIGHT","HOLIDAY_NIGHT"];
  const keys=["YEAR_HOUR_BEFORE","YEAR_HOUR_TOTAL","YEAR_HOUR_EXEMPT","YEAR_HOUR_BEYOND","YEAR_HOUR_REMAIN",
    "OVER_DAY","OVER_MONTH","OVER_YEAR","MAX_MONTH",...parts.map(p=>"YEAR_BEYOND_"+p),...parts.map(p=>"YEAR_EXEMPT_"+p),"MAX_YEAR"];
  expect(keys.map(k=>values["OVERTIME_"+k])).toEqual([26.25,26.25,21,5.25,179,0,0,0,40,0.25,0.5,0.75,1,1.25,1.5,1,2,3,4,5,6,200]);
});
