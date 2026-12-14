import { loadTemplateExtraSources } from "./attendance-template-extra-sources";
import { compileTemplateFormulas, evaluateTemplateFormulas } from "./attendance-template-formulas";
import { missionDayValues } from "./attendance-template-mission-hours";
import { templateSourceDay } from "./attendance-template-sources";

const zone = "Asia/Ho_Chi_Minh";
const columns = ["DATES!MISSION_HOUR","DATES!MISSION_MINUTE","MISSIONS!HOUR","MISSIONS!REAL_HOUR",
  "DATES!CAL_WORKHOUR_MISSION","DATES!CAL_WORKDAY_MISSION"];
const formulas = compileTemplateFormulas(columns.map((key,index) => ({
  scope:"MONTH", kind:"constant", key:"QA_"+index, label:key, expression:"=SUM("+key+")",
  result:"number", personal:false, company:true, description:""
})));

async function loadNight(fromTime:string,toTime:string,required=false,known=true) {
  const fromDate="2026-12-12", toDate="2026-12-13";
  const dates=[fromDate,toDate];
  const request={findMany:jest.fn().mockResolvedValue([{
    id:"trip", requesterId:"e", type:"business_trip", payload:{
      days:[{date:fromDate,fromTime,toTime:null},{date:toDate,fromTime:null,toTime}],
      ranges:[{fromDate,toDate,fromTime,toTime}], attendanceCloseRequested:required
    }
  }])};
  const extras=await loadTemplateExtraSources({request} as never,["e"],fromDate,toDate,toDate,zone,
    new Set(["MISSIONS"]), new Map([["e:"+fromDate,[]],["e:"+toDate,known?[]:null]]));
  const rows=extras.get("e");
  const day={shiftId:null,workedMinutes:0,workUnits:0,paidLeaveUnits:0,lateMinutes:0,earlyMinutes:0,
    status:"on_time",overtimeMinutes:0,flags:[],policySnapshot:{},nightMinutes:0,checkIn:null,checkOut:null};
  const cells=dates.map(date=>{
    const values=missionDayValues(rows?.get(date)?.MISSIONS);
    return {date,values,source:templateSourceDay(day,date,new Map(),[],values,zone)};
  });
  return {cells,dates,rows};
}

it.each([
  ["22:00","02:00",[1.98,8,9.98,4,8,1]],
  ["21:00","03:00",[2.98,8,10.98,6,8,1]],
  ["18:00","01:30",[0,0,8,7.5,8,1]]
] as const)("Trial 563 separates paid, raw and elapsed hours for %s to %s",async(start,end,expected)=>{
  const {cells,dates,rows}=await loadNight(start,end);
  const result=evaluateTemplateFormulas(formulas,cells,dates,undefined,{},rows);
  expect(result.issues).toEqual([]);
  expect(columns.map((_,i)=>result.month["QA_"+i])).toEqual(expected);
  expect(cells[0].values.MISSION_HOUR).toBe(expected[0]);
  expect(cells[1].values.MISSION_HOUR).toBe(0);
  for(const cell of result.days)expect(cell.values).toMatchObject({
    CAL_WORKDAY:0.5,CAL_WORKHOUR:4,CAL_WORKMINUTE_MISSION:240
  });
});

it.each([
  ["22:00","02:00",true,true],["22:00","02:00",false,false],
  ["22:00","12:00",false,true],["25:00","01:00",false,true],
  ["21:00","00:00",false,true]
] as const)("does not infer night credit for %s to %s with required=%s known=%s",async(start,end,required,known)=>{
  const {cells}=await loadNight(start,end,required,known);
  for(const cell of cells)expect(cell.source.templateValues.CAL_WORKMINUTE_MISSION).toBe(0);
});

it("uses only main shifts for the seven daily leave totals, and shift rows for both monthly totals",()=>{
  const keys=["LEAVE","LEAVE_P","LEAVE_NOREASON","LEAVE_WORKHOUR","LEAVE_WORKDAY","LEAVE_NOWORKHOUR","LEAVE_NOWORKDAY"];
  const date="2026-12-04";
  const rows=compileTemplateFormulas([...keys.map((key,index)=>({
    scope:"DATES",kind:"column",key:"DAILY_"+index,label:key,expression:key,result:"number",personal:true,company:true,description:""
  })), ...["LEAVE_P","LEAVE_NOREASON"].map(key=>({
    scope:"MONTH",kind:"column",key:"ALL_"+key,label:key,expression:key,result:"number",personal:true,company:true,description:""
  }))]);
  const base={shiftId:"s",workedMinutes:0,workUnits:0,paidLeaveUnits:0,lateMinutes:0,earlyMinutes:0,
    status:"on_time",overtimeMinutes:0,flags:[],policySnapshot:null};
  const part=(main:number)=>({...base,templateValues:{IS_MAIN:main,...Object.fromEntries(keys.map(k=>[k,main?0.5:0.25]))}});
  const source={...base,policySnapshot:{shiftParts:[part(1),part(0)]}};
  const result=evaluateTemplateFormulas(rows,[{date,source}],[date]);
  expect(result.issues).toEqual([]);
  expect(keys.map((_,i)=>result.days[0].values?.["DAILY_"+i])).toEqual(keys.map(()=>0.5));
  expect(result.month).toMatchObject({ALL_LEAVE_P:0.75,ALL_LEAVE_NOREASON:0.75});
});
