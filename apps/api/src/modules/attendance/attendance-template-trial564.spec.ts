import {templateEmploymentDays,templateSalaryFacts,templateSegments} from "./attendance-template-segments";
import {segmentMissionRows} from "./attendance-template-mission-hours";
import type {TemplateExtraRows} from "./attendance-template-formulas";
import {datesBetween} from "../shifts/shift-resolver";

const dates=datesBetween("2026-12-01","2026-12-31");
const state={department:{id:"d",name:"QA"},position:null,jobTitle:null};

it("Trial 564 splits salary at a new P1 and then at a gross change, independent of allowances",()=>{
  const line=(code:string,amount:string,kind="salary")=>({amount,component:{id:code,code,kind}});
  const base=line("basic","3121312"),p1=line("P1","1312555"),last=line("basic","4141313");
  const at=templateSalaryFacts([
    {effectiveFrom:new Date(dates[0]),effectiveTo:new Date(dates[10]),lines:[base]},
    {effectiveFrom:new Date(dates[11]),effectiveTo:new Date(dates[11]),lines:[base,p1]},
    {effectiveFrom:new Date(dates[12]),effectiveTo:new Date(dates[13]),lines:[last,p1]},
    {effectiveFrom:new Date(dates[14]),effectiveTo:null,lines:[p1,last,line("meal","100","allowance")]}
  ],value=>value);
  const segments=templateSegments(dates,templateEmploymentDays(dates,state,[]),["position_salary"],
    date=>({...at(date),standard:"26",contract:"",workForm:"",level:""}));
  expect(segments.map(s=>[s.from,s.to])).toEqual([[dates[0],dates[10]],[dates[11],dates[11]],[dates[12],dates[30]]]);
});

it("each split sees the whole overlapping trip once, without duplicating a full period or leaking adjacent rows",()=>{
  const first=dates[11],last=dates[12];
  const trip={MISSION_ID:"qa130",DATE_START:first,DATE_END:last,REAL_HOUR:2};
  const rows=new Map<string,TemplateExtraRows>([
    [first,{MISSIONS:[{...trip,TRIP_RAW_HOURS:1.98,HOUR:1.98}]}],
    [last,{MISSIONS:[{...trip,TRIP_RAW_HOURS:0,HOUR:8},{MISSION_ID:"another",REAL_HOUR:5}]}]
  ]);
  for(const day of [first,last]){
    const slice=segmentMissionRows(rows,[day])!;
    expect([...slice.keys()]).toEqual([day]);
    expect(slice.get(day)?.MISSIONS?.[0]).toMatchObject({REAL_HOUR:4,HOUR:day===first?1.98:8});
  }
  expect(segmentMissionRows(rows,[first])?.get(first)?.MISSIONS).toHaveLength(1);
  expect(segmentMissionRows(rows,[last])?.get(last)?.MISSIONS?.[1].REAL_HOUR).toBe(5);
  const full=segmentMissionRows(rows,[first,last])!;
  expect([first,last].map(day=>full.get(day)?.MISSIONS?.[0].REAL_HOUR)).toEqual([2,2]);
  rows.delete(last);
  expect(segmentMissionRows(rows,[first])?.get(first)?.MISSIONS?.[0].REAL_HOUR).toBe(2);
});
