import { decisionFacts,decisionKeys,decisionValues } from "./attendance-template-decisions";
import { compileTemplateFormulas,evaluateTemplateFormulas } from "./attendance-template-formulas";
import { readsMonthKeys,salaryKeys } from "./attendance-template-finance";

const date="2026-12-01";
const employeeId="qa";
const amounts=new Map([["bonus",300],["fine",50],["grant",10],["none",0]]);
const pii={decryptAmount:jest.fn((value:string)=>amounts.get(value))};
const row={employeeId,effectiveDate:new Date(date),payment:"payroll" as const,execution:"payroll" as const,paymentMethod:"payroll",penaltyName:"QA"};
const data={bonus:[{...row,amount:"bonus"},{...row,amount:"bonus",effectiveDate:new Date("2026-12-31")}],
 penalty:[{...row,compensation:"fine"},{...row,compensation:null},{...row,employeeId:"other",compensation:"none"}],
 welfare:[{...row,amount:"grant"}]};
const formula=(key:string)=>({key:"QA_"+key,label:key,scope:"MONTH",kind:"constant",expression:"="+key,result:key==="PENALTY_DESC"?"text":"number",personal:false,company:true,description:""});

it("loads only requested decision amounts for people on this page, with inclusive dates",async()=>{
 const findMany=jest.fn().mockResolvedValue(data.penalty);
 const db={employeeDiscipline:{findMany},employeeReward:{findMany:async()=>[]},employeeWelfareGrant:{findMany:async()=>[]}} as never;
 expect(await decisionFacts(db,[employeeId],date,date,new Set(["PENALTY_MONEY"]))).toEqual({...data,bonus:[],welfare:[]});
 expect(findMany).toHaveBeenCalledWith({where:{employeeId:{in:["qa"]},effectiveDate:{gte:new Date(date),lte:new Date(date)}},orderBy:[{effectiveDate:"asc"},{createdAt:"asc"},{id:"asc"}],select:{employeeId:true,effectiveDate:true,execution:true,compensation:true,penaltyName:false}});
 await decisionFacts(db,[],date,date,new Set(decisionKeys));
 expect(findMany).toHaveBeenCalledTimes(1);
});
it("protects direct and qualified financial references, distinguishes zero from blank and splits correctly",()=>{
 const values=decisionValues(data,pii as never,new Set(decisionKeys));
 for(const key of decisionKeys)for(const prefix of ["","MONTH!"])
   expect(readsMonthKeys(compileTemplateFormulas([{...formula(key),expression:"="+prefix+key}]),salaryKeys)).toBe(true);
 expect(values(employeeId,date,"2026-12-31")).toEqual({BONUS_MONEY:600,PENALTY_MONEY:50,PENALTY_MONEY_DEPART:50,WELFARE_MONEY:10,PENALTY_DESC:"1. Ngày 01/12/2026, phạt 50, lý do QA"});
 expect(values(employeeId,"2026-12-02","2026-12-31")).toEqual({BONUS_MONEY:300,PENALTY_MONEY:0,PENALTY_MONEY_DEPART:0,WELFARE_MONEY:0,PENALTY_DESC:""});
 const rows=compileTemplateFormulas(decisionKeys.map(formula));
 const result=evaluateTemplateFormulas(rows,[{date,source:null}],[date],undefined,values("other",date,date));
 expect(result.month).toMatchObject({QA_BONUS_MONEY:0,QA_PENALTY_MONEY:0,QA_WELFARE_MONEY:0});
 expect(result.issues).toEqual([]);
 expect(pii.decryptAmount).toHaveBeenCalledWith("fine",{table:"EmployeeDiscipline",column:"compensation"});
});
it("Trial 560 yields zero hours with no shifts and a blank penalty without a decision",()=>{
 const rows=compileTemplateFormulas(["PENALTY_MONEY","TOTAL_WORKHOUR","TOTAL_WORKHOUR_SHIFT"].map(formula));
 const result=evaluateTemplateFormulas(rows,[{date,source:null}],[date],undefined,{PENALTY_MONEY:null});
 expect(result.issues).toEqual([]);
 expect(result.month).toMatchObject({QA_PENALTY_MONEY:null,QA_TOTAL_WORKHOUR:0,QA_TOTAL_WORKHOUR_SHIFT:0});
 const source={shiftId:"s",workedMinutes:390,workUnits:1,paidLeaveUnits:0,lateMinutes:0,earlyMinutes:0,status:"present",overtimeMinutes:60,flags:[],policySnapshot:null};
 const positive=evaluateTemplateFormulas(rows,[{date,source}],[date],undefined,{PENALTY_MONEY:100});
 expect(positive.month).toMatchObject({QA_PENALTY_MONEY:100,QA_TOTAL_WORKHOUR:7.5,QA_TOTAL_WORKHOUR_SHIFT:6.5});
});
it("Trial 560: a settled penalty does not carry over to payroll, and a payroll penalty is counted once",()=>{
 const settled={...row,effectiveDate:new Date("2026-12-12"),execution:"settled" as const,compensation:"12345"};
 const payroll={...row,effectiveDate:new Date("2026-12-13"),penaltyName:"Đi muộn 2 phút",compensation:"23789"};
 const cipher={decryptAmount:jest.fn(Number)};
 const values=decisionValues({bonus:[],welfare:[],penalty:[settled,payroll]},cipher as never,new Set(decisionKeys));
 expect(values("qa",date,"2026-12-11")).toMatchObject({PENALTY_MONEY:null,PENALTY_DESC:""});
 expect(values("qa",date,"2026-12-12")).toMatchObject({PENALTY_MONEY:0,PENALTY_DESC:""});
 expect(values("qa",date,"2026-12-13")).toEqual({PENALTY_MONEY:23789,PENALTY_MONEY_DEPART:23789,PENALTY_DESC:"1. Ngày 13/12/2026, phạt 23,789, lý do Đi muộn 2 phút",WELFARE_MONEY:0,BONUS_MONEY:0});
 expect(cipher.decryptAmount).toHaveBeenCalledTimes(1);
});

it("Trial 560 keeps department penalties per employee, returns zero for a peer and respects segment boundaries",async()=>{
 const key="PENALTY_MONEY_DEPART";
 const requested=new Set([key]);
 const findMany=jest.fn().mockResolvedValue([{...row,effectiveDate:new Date("2026-12-13"),compensation:"23789"}]);
 const db={employeeDiscipline:{findMany},employeeReward:{findMany:async()=>[]},employeeWelfareGrant:{findMany:async()=>[]}} as never;
 const facts=await decisionFacts(db,[employeeId,"peer"],date,"2026-12-31",requested);
 expect(findMany.mock.calls[0][0].select).toMatchObject({compensation:true,penaltyName:false});
 const values=decisionValues(facts,{decryptAmount:Number} as never,requested);
 expect(values("peer",date,"2026-12-31")).toEqual({[key]:0});
 expect(values(employeeId,date,"2026-12-12")).toEqual({[key]:0});
 const inputs=values(employeeId,"2026-12-13","2026-12-31");
 expect(inputs).toEqual({[key]:23789});
 const formulas=compileTemplateFormulas([formula(key)]);
 expect(readsMonthKeys(formulas,salaryKeys)).toBe(true);
 expect(evaluateTemplateFormulas(formulas,[{date,source:null}],[date],undefined,inputs).month["QA_"+key]).toBe(23789);
});
