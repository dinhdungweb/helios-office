import {loadTemplateExtraSources} from "./attendance-template-extra-sources";
import {compileTemplateFormulas,evaluateTemplateFormulas,type TemplateExtraRows} from "./attendance-template-formulas";
import {missionDayValues,missionFields,missionRequestRows} from "./attendance-template-mission-hours";
import {requiresProtectedReport} from "./attendance-template-protected";
import {templateEmploymentDays,templateSalaryFacts,templateSegments} from "./attendance-template-segments";

const first="2026-12-13",last="2026-12-14";
const formula=(expression:string,index=0,scope="MONTH")=>({
  scope,kind:"column",key:"QA_"+index,label:"QA",expression,result:"number",personal:false,company:true,description:""
});

it("Trial 565 keeps a 0CT marker but excludes the missing punch and pre-employment trips from both fee totals",async()=>{
  const dates=["2026-12-04","2026-12-09",first,last];
  const requests=dates.map((date,i)=>({
    id:String(133+i),requesterId:"e",type:"business_trip",payload:{
      attendanceCloseRequested:i%2===0,estimatedCost:i%2===0?12345:22222,
      destination:"QA "+date,tripReason:i%2===0?"Đi việc công ty":"",purpose:"PRIVATE",
      days:[{date,fromTime:"08:00",toTime:i%2===0?"12:00":"13:00",templateOnly:true}],
      ranges:[{fromDate:date,toDate:date}]
    }
  }));
  const inputs=["SUM(MISSIONS!MONEY)","SUM(DATES!MISSION_MONEY)","SUM(DATES!MISSION_ATTENDANCE)",
    "COUNT(MISSIONS!HOUR)","SUM(MISSIONS!REAL_HOUR)",'SUMIFS(MISSIONS!MONEY,MISSIONS!ADDRESS,"QA 2026-12-14")',
    'SUMIFS(MISSIONS!MONEY,MISSIONS!REASONS_FOR_WORK,"Đi việc công ty")'];
  const formulas=compileTemplateFormulas(inputs.map((expression,i)=>formula(expression,i)));
  const markers=new Set<string>();
  const data=await loadTemplateExtraSources({request:{findMany:async()=>requests}} as never,["e"],dates[0],last,last,
    "Asia/Ho_Chi_Minh",new Set(["MISSIONS"]),new Map(dates.map(d=>["e:"+d,[]])),
    new Map(dates.map(d=>["e:"+d,new Map()])),{
      markers,fields:missionFields(formulas),employment:new Map([["e",{start:first,end:null}]])
    });
  const rows=data.get("e");
  expect([...markers]).toEqual(["e:"+first,"e:"+last]);
  expect(JSON.stringify([...rows!.values()])).not.toContain("PRIVATE");
  const cells=dates.map(date=>({date,source:null,values:missionDayValues(rows?.get(date)?.MISSIONS)}));
  const result=evaluateTemplateFormulas(formulas,cells,dates,undefined,{},rows);
  expect(result.issues).toEqual([]);
  expect(inputs.map((_,i)=>result.month["QA_"+i])).toEqual([22222,22222,0,1,5,22222,0]);
});

it("protects local fields and range criteria but does not restrict ordinary time formulas or literals",()=>{
  for(const [scope,expr] of [["DATES","MISSION_REASON"],["DATES","MISSION_MONEY"],["MISSIONS","ADDRESS"],
    ["MISSIONS","MONEY"],["MISSIONS","REASONS_FOR_WORK"],["MONTH",'SUMIFS(MISSIONS!HOUR,MISSIONS!ADDRESS,"QA")']]){
    expect(requiresProtectedReport(compileTemplateFormulas([formula(expr,0,scope)]))).toBe(true);
  }
  expect(requiresProtectedReport(compileTemplateFormulas([formula("SUM(MISSIONS!REAL_HOUR)")]))).toBe(false);
  expect(requiresProtectedReport(compileTemplateFormulas([formula('"MISSIONS!MONEY"')]))).toBe(false);
});

it("counts a verified overnight request once without losing either day or unrelated records",()=>{
  const trip={MISSION_ID:"130",DATE_START:first,DATE_END:last,REAL_HOUR:2,TRIP_RAW_HOURS:0};
  const rows=new Map<string,TemplateExtraRows>([
    [first,{MISSIONS:[{...trip,HOUR:1.98,TIME_START:"22:00",MONEY:111}]}],
    [last,{MISSIONS:[{...trip,HOUR:8,TIME_END:"02:00",MONEY:0},{MISSION_ID:"other",HOUR:1}],CHECKINOUTS:[{TIME:"02:00"}]}]
  ]);
  const rolled=missionRequestRows(rows)!;
  expect(rolled.get(first)?.MISSIONS).toEqual([expect.objectContaining({HOUR:9.98,REAL_HOUR:4,TIME_END:"02:00",MONEY:111})]);
  expect(rolled.get(last)).toEqual({MISSIONS:[{MISSION_ID:"other",HOUR:1}],CHECKINOUTS:[{TIME:"02:00"}]});
  expect(rows.get(first)?.MISSIONS?.[0].REAL_HOUR).toBe(2);
  expect(rows.get(last)?.MISSIONS).toHaveLength(2);
});

it("uses the first day of employment as the opening allowance, then splits on a changed component",()=>{
  const state={department:{id:"d",name:"QA"},position:null,jobTitle:null};
  const pay=templateSalaryFacts([first,last].map((date,i)=>({
    effectiveFrom:new Date(date),effectiveTo:i?null:new Date(first),
    lines:[{component:{id:"93",kind:"allowance"},amount:i?"141400":"131200"},
      {component:{id:"87",kind:"allowance"},amount:"232300"}]
  })),value=>value);
  const dates=[first,last,"2026-12-15"];
  const segments=templateSegments(dates,templateEmploymentDays(dates,state,[]),["position_salary","allowance"],
    date=>({...pay(date),standard:"26",contract:"",workForm:"",level:""}));
  expect(segments.map(row=>[row.from,row.to])).toEqual([[first,first],[last,dates[2]]]);
});
