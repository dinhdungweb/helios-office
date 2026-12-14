import {compileTemplateFormulas,evaluateTemplateFormulas} from "./attendance-template-formulas";
import {loadTemplateExtraSources} from "./attendance-template-extra-sources";
import {missionDayValues,readsMissionSources} from "./attendance-template-mission-hours";

const keys=["DATES!MISSIONDAY","DATES!MISSION_HOUR","DATES!MISSION_MINUTE","DATES!MISSION_ATTENDANCE","MISSIONS!IS_WORK_ABROAD","MISSIONS!HOUR"];
const formulas=compileTemplateFormulas(keys.map((key,index)=>({
  scope:"MONTH", kind:"constant", key:"QA_"+index, label:key, expression:"=SUM("+key+")",
  result:"number", personal:false, company:true, description:""
})));
const date="2026-12-11";

it.each([
  ["international","17:00",[1,8,8,0,1,9]],
  ["domestic","10:30",[0.5,2.5,8,0,0,2.5]],
  ["none","",[0,0,0,0,0,0]]
] as const)("Trial 562 computes the six mission columns for %s",async(travelType,toTime,expected)=>{
  const request={findMany:jest.fn().mockResolvedValue(travelType==="none"?[]:[{
    id:"trip",requesterId:"e",type:"business_trip",payload:{
      days:[{date,fromTime:"08:00",toTime}],travelType,attendanceCloseRequested:false,
      destination:"PRIVATE",estimatedCost:50000
    }
  }])};
  const extras=await loadTemplateExtraSources({request} as never,["e"],date,date,date,"Asia/Ho_Chi_Minh",new Set(["MISSIONS"]),new Map([["e:"+date,[]]]));
  const rows=extras.get("e");
  const values=missionDayValues(rows?.get(date)?.MISSIONS);
  const result=evaluateTemplateFormulas(formulas,[{date,source:null,values}],[date],undefined,{},rows);
  expect(result.issues).toEqual([]);
  expect(keys.map((_,index)=>result.month["QA_"+index])).toEqual(expected);
  expect(JSON.stringify(rows?.get(date)??{})).not.toMatch(/PRIVATE|50000/);
  expect(readsMissionSources(formulas.slice(0,1))).toBe(true);
});

it("does not book carry hours a second time or replace missing punch attribution with booked time",()=>{
  expect(missionDayValues([{BOOKED_TRIP:0,REAL_HOUR:2}]).MISSIONDAY).toBe(0);
  const trip={BOOKED_TRIP:1,MISSION_ATTENDANCE:1,HOUR:8};
  expect(missionDayValues([{...trip,REAL_HOUR:null}]).MISSION_HOUR).toBeNull();
  expect(missionDayValues([{...trip,REAL_HOUR:0}])).toMatchObject({MISSION_ATTENDANCE:1,MISSIONDAY:0,MISSION_HOUR:0,MISSION_MINUTE:0});
});

it("Trial 128 and 129 accumulate two distinct trip days without treating raw minutes as credited time",()=>{
  const entries=[["2026-12-10",5],["2026-12-11",2.5]] as const;
  const extras=new Map(entries.map(([day,hours])=>[day,{MISSIONS:[
    {BOOKED_TRIP:1,MISSION_ATTENDANCE:0,IS_WORK_ABROAD:0,HOUR:hours,REAL_HOUR:0}
  ]}]));
  const cells=entries.map(([date])=>({date,source:null,values:missionDayValues(extras.get(date)?.MISSIONS)}));
  const result=evaluateTemplateFormulas(formulas,cells,cells.map(c=>c.date),undefined,{},extras);
  expect(result.issues).toEqual([]);
  expect(keys.map((_,i)=>result.month["QA_"+i])).toEqual([1.5,7.5,16,0,0,7.5]);
});
