import {plainToInstance} from "class-transformer";
import {validate} from "class-validator";
import {TIMESHEET_SPLITS,UpdateAttendancePolicyDto} from "../shifts/shifts.dto";
import {shiftTypeTimeline,templateSplitModes} from "./attendance-template-segments";
import {templateDayJobStatus} from "./attendance-template.service";
import {loadTemplateExtraSources} from "./attendance-template-extra-sources";
import {missionDayValues,missionFields,missionRequestRows} from "./attendance-template-mission-hours";
import {compileTemplateFormulas,evaluateTemplateFormulas} from "./attendance-template-formulas";

it("keeps company options distinct from per-template overrides and rejects unknown values",async()=>{
  const validateSplit=(timesheetSplit:string[])=>validate(plainToInstance(UpdateAttendancePolicyDto,{timesheetSplit}));
  expect(await validateSplit([...TIMESHEET_SPLITS])).toHaveLength(0);
  expect((await validateSplit(["bogus"])).some(err=>err.property==="timesheetSplit")).toBe(true);
  expect(templateSplitModes({splitMode:"default"},TIMESHEET_SPLITS)).toEqual([
    "standard","organization","position_salary","allowance","contract","job_standard","level","work_form","shift_type"
  ]);
  expect(templateSplitModes({splitMode:"default"},["none"])).toEqual([]);
  expect(templateSplitModes({splitMode:"none"},TIMESHEET_SPLITS)).toEqual([]);
  expect(templateSplitModes({splitMode:"default",splitModes:["contract"]},TIMESHEET_SPLITS)).toEqual(["contract"]);
  expect(templateSplitModes({splitMode:"shift_type"})).toEqual([]);
});

it("carries the last type across rest days and ignores repeated or reordered types",()=>{
  const types=[[],["fixed"],[],["flexible","fixed"],["fixed","flexible","fixed"],["flexible"],[]];
  const result=shiftTypeTimeline(types.map((_,i)=>String(i)),d=>types[Number(d)]);
  expect([...result.values()]).toEqual(["fixed","fixed","fixed","fixed+flexible","fixed+flexible","flexible","flexible"]);
});

it("returns LEAVING for actual maternity days inside employment only",()=>{
  const job={start:"2026-12-01",end:"2026-12-14"};
  const leave=[{code:"maternity",units:1}];
  expect(templateDayJobStatus(job.start,job,leave)).toBe("LEAVING");
  expect(templateDayJobStatus(job.end,job,[{code:"annual",units:1}])).toBe("WORKING");
  expect(templateDayJobStatus(job.end,job,[{code:"maternity",units:0}])).toBe("WORKING");
  expect(templateDayJobStatus("2026-12-15",job,leave)).toBe("STOP_WORKING");
});

it("Trial 567: counts both dates of 138, one fee per request, no unverified 137 or leaked fee",async()=>{
  const dates=["05","06","09","10"].map(d=>"2026-12-"+d);
  const requests=[0,2].map(i=>{
    const fromDate=dates[i],toDate=dates[i+1],fromTime=i?"22:00":"21:00",toTime=i?"03:00":"02:00";
    return {type:"business_trip",id:i?"137":"138",requesterId:"e",payload:{
      ranges:[{fromDate,toDate,fromTime,toTime}],attendanceCloseRequested:Boolean(i),
      estimatedCost:i?34789:100000,tripReason:i?"Đi việc công ty":"",
      days:[{date:fromDate,fromTime,templateOnly:true},{date:toDate,toTime,templateOnly:true}]
    }};
  });
  const inputs=["SUM(DATES!MISSION_MONEY)","SUM(MISSIONS!MONEY)","COUNT(MISSIONS!HOUR)",
    "SUM(MISSIONS!REAL_HOUR)","SUM(DATES!MISSION_ATTENDANCE)",'SUMIFS(MISSIONS!MONEY,MISSIONS!REASONS_FOR_WORK,"Đi việc công ty")'];
  const formulas=compileTemplateFormulas(inputs.map((expression,i)=>({
    scope:"MONTH",kind:"column",key:"QA_"+i,label:"QA",expression,result:"number",personal:false,company:true,description:""
  })));
  const markers=new Set<string>();
  const load=async(fields:Set<string>)=>(await loadTemplateExtraSources({request:{findMany:async()=>requests}} as never,
    ["e"],dates[0],dates[3],dates[3],"Asia/Ho_Chi_Minh",new Set(["MISSIONS"]),
    new Map(dates.map(date=>["e:"+date,[]])),new Map(dates.map(date=>["e:"+date,new Map()])),
    {markers,fields,employment:new Map([["e",{start:dates[0],end:null}]])})).get("e")!;
  const rows=await load(missionFields(formulas));
  const cells=dates.map(date=>({date,source:null,values:missionDayValues(rows.get(date)?.MISSIONS)}));
  expect(cells.map(cell=>cell.values.MISSION_MONEY)).toEqual([100000,100000,0,0]);
  expect(markers.size).toEqual(4);
  const result=evaluateTemplateFormulas(formulas,cells,dates,undefined,{},missionRequestRows(rows));
  expect(result.issues).toEqual([]);
  expect(inputs.map((_,i)=>result.month["QA_"+i])).toEqual([200000,100000,1,5,0,0]);
  expect(JSON.stringify([...(await load(new Set())).values()])).not.toMatch(/100000|34789|TRIP_DAILY_FEE|MONEY/);
});
