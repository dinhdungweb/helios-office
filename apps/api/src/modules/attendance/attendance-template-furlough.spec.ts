import { defaultLeavePolicy } from "../leave/leave-policy.types";
import { loadTimesheetLeave } from "./timesheet-leave";
import { compileTemplateFormulas, evaluateTemplateFormulas } from "./attendance-template-formulas";
import { furloughKeys, furloughValues } from "./attendance-template-furlough";

const person={id:"qa",departmentIds:["qa"],positionId:null,titleId:null,levelId:null};
const config={monthlyStartDay:1,policies:[{...defaultLeavePolicy("qa","2025-01"),cycleMonth:7}]};
const from="2026-12-01",to="2026-12-31";
const rows=compileTemplateFormulas(furloughKeys.map((key,i)=>({
  scope:"MONTH",kind:"constant",key:"CHECK_"+i,label:key,expression:"="+key,result:i===3?"text":"number",
  personal:false,company:true,description:""
})));
async function ledger(date?:string) {
  const usage=date?[{field:"used",effectiveDate:new Date(date),amount:1}]:[];
  const db={
    leaveType:{findMany:async()=>[]},attendanceAdjustment:{findMany:async()=>[]},
    leaveBalance:{findMany:async()=>[{
      employeeId:"qa",year:2026,entitled:5,used:usage.length,
      transactions:[{field:"entitled",effectiveDate:new Date("2026-11-30"),amount:5},...usage]
    },{employeeId:"zero",year:2026,entitled:0,used:0,transactions:[]}]}
  };
  return loadTimesheetLeave(db as never,["qa","zero","none"],from,to,"Asia/Ho_Chi_Minh",true,true);
}
it.each([
  [undefined,[5,0,5,"5",0,5]],
  ["2026-12-07",[5,1,4,"5",1,4]],
  ["2026-11-30",[4,0,4,"5",1,4]]
] as const)("Trial 560 distinguishes period and year when usage is %s",async(date,expected)=>{
  const balances=await ledger(date);
  for(const [id,values] of [["qa",expected],["zero",[0,0,0,"0",0,0]],["none",Array(6).fill(null)]] as const){
    const source=furloughValues(balances,config,{...person,id},from,to);
    const result=evaluateTemplateFormulas(rows,[],[],undefined,source);
    expect(result.issues).toEqual([]);
    expect(furloughKeys.map((_,i)=>result.month["CHECK_"+i])).toEqual(values);
  }
});
it("honours the applicable policy cycle, including previous calendar year and custom cutoffs",async()=>{
  const balances=await ledger();
  const periodFor=jest.spyOn(balances,"periodFor");
  furloughValues(balances,{...config,monthlyStartDay:26},person,"2026-02-01","2026-02-28");
  expect(periodFor).toHaveBeenCalledWith("qa","2025-07-26","2026-02-28");
  furloughValues(balances,{...config,policies:[]},person,from,to);
  expect(periodFor).toHaveBeenCalledWith("qa","2026-01-01",to);
});
