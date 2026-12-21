import {ConfigService} from "@nestjs/config";
import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {compileTemplateFormulas,evaluateTemplateFormulas} from "./attendance-template-formulas";
import {salaryKeys,compensationKeys,readsMonthKeys,openAttendanceReport,sealSalaryReport,salaryMonth} from "./attendance-template-finance";
import {compensationMovements,compensationPeriod} from "./attendance-template-compensation";
import {visibleAttendanceTemplates} from "./attendance-template-access";

const pii=new PiiCipherService(new ConfigService({PII_ENCRYPTION_KEY:"snapshot test key",PII_INDEX_KEY:"snapshot test index"}));
const line=(code:string,amount:number,kind="salary")=>({component:{id:code,code,kind},amount:pii.encryptAmount(amount,{table:"SalaryProfileLine",column:"amount"})});
const dec="2026-12-01",end="2026-12-31",today="2026-12-13",profile={effectiveFrom:new Date(today),effectiveTo:null,lines:[line("P1",1213000),line("bonus",200,"allowance")]};
const compile=(keys:string[])=>compileTemplateFormulas(keys.map((key,i)=>({scope:"MONTH",kind:"constant",key:"CHECK_"+i,label:key,expression:"="+key,result:"number",personal:false,company:true,description:""})));
const trial=compile(["SALARY_REAL","SALARY_TYPE_P1","COMPENSATORY_BEGIN","COMPENSATORY_ADD","COMPENSATORY_USE","COMPENSATORY_REST"]);
const credit={date:today,field:"adjusted",minutes:210};
const period=compensationPeriod([credit],dec,end,today);
it("replays Trial 554 before and after adding gross without adding P1 or allowances to it",()=>{
  expect(readsMonthKeys(trial,salaryKeys)).toBe(true);
  expect(readsMonthKeys(trial,compensationKeys)).toBe(true);
  expect(readsMonthKeys(compile(["COMPENSATORY_USE"]),salaryKeys)).toBe(false);
  for(const gross of [null,0,2726000]){
    const pay=salaryMonth([{...profile,lines:[...profile.lines,...(gross===null?[]:[line("basic",gross)])]}],end,pii);
    const result=evaluateTemplateFormulas(trial,[{date:dec,source:null}],[dec],undefined,{...pay,...period});
    expect(result.issues).toEqual([]);
    expect(result.month).toMatchObject({CHECK_0:gross,CHECK_1:1213000,CHECK_2:0,CHECK_3:3.5,CHECK_4:0,CHECK_5:3.5});
    expect(result.columnTotals["MONTH!CHECK_0"]).toBe(gross);
  }
});
it("keeps net and gross separate on the segment end date",()=>{
  const rows=[profile,{effectiveFrom:new Date(dec),effectiveTo:new Date("2026-12-12"),lines:[line("cb",100),line("NET",81)]}];
  expect(salaryMonth(rows,dec,pii)).toEqual({SALARY_REAL:100,SALARY_TYPE_CB:100,SALARY_TYPE_NET:81,SALARY_TYPE_P1:0});
  expect(salaryMonth(rows,today,pii).SALARY_REAL).toBeNull();
  expect(evaluateTemplateFormulas(compile(["SALARY_REAL/2"]),[],[],undefined,{SALARY_REAL:null}).issues.join()).toContain("Phép tính cần giá trị dạng số");
});
it("keeps salary reports out of ordinary viewer scopes even when no HR filters exist",()=>{
  expect(JSON.stringify(visibleAttendanceTemplates({account:{id:"a"}} as never))).toContain("salary");
});
it("encrypts the whole snapshot, authenticates the template and period and accepts legacy JSON",()=>{
  const value={items:[{pay:2726000}]},sealed=sealSalaryReport(pii,"a","2026-12",value);
  expect(JSON.stringify(sealed)).not.toContain("2726000");
  expect(openAttendanceReport(sealed,pii,"a","2026-12")).toEqual(value);
  expect(()=>openAttendanceReport(sealed,pii,"a","2027-01")).toThrow();
  expect(()=>openAttendanceReport(sealed,pii,"b","2026-12")).toThrow();
  expect(openAttendanceReport(value,undefined,"b","2026-12")).toEqual(value);
});
it("uses exact approved minutes, counts an adjustment once and omits reversed and pending credits",()=>{
  const item={field:"adjusted",amount:0.43,effectiveDate:null,createdAt:new Date(dec),requestId:"r"};
  const sources=new Map([["r",{status:"approved",type:"overtime",payload:{},overtimeCreditSource:{minutesByDate:{[today]:210,"2027-01-01":90}}}]]);
  expect(compensationMovements(2026,[item,{...item,field:"pending"}],sources,480,"Asia/Ho_Chi_Minh")).toEqual([credit]);
  expect(compensationMovements(2026,[item,{...item,amount:-0.43}],sources,480,"Asia/Ho_Chi_Minh")).toEqual([]);
});
it("splits opening and usage by period and does not invent future balances",()=>{
  const moves=[credit,{field:"used",date:"2026-12-18",minutes:45}];
  expect(compensationPeriod(moves,"2026-12-16",end,today)).toEqual({COMPENSATORY_BEGIN:3.5,COMPENSATORY_ADD:0,COMPENSATORY_USE:-0.75,COMPENSATORY_REST:2.75});
  expect(Object.values(compensationPeriod(moves,"2027-01-01","2027-01-31",today))).toEqual([null,null,null,null]);
  expect(compensationPeriod([...moves,{field:"carriedOver",date:"2027-01-01",minutes:120}],"2027-01-01","2027-01-31","2027-01-05").COMPENSATORY_BEGIN).toBe(2);
});
it("protects configured component codes and separates taxes, insurance and allowances",()=>{
  const lines=[line("P3",1213),line("meal",220,"allowance"),{...line("fuel",50,"allowance"),component:{id:"fuel",kind:"allowance",code:"fuel",taxable:true}}];
  const keys=["SALARY_TYPE_P3","SALARY_ALLOW","SALARY_ALLOW_TAX","SALARY_ALLOW_NO_TAX","SALARY_ALLOW_MEAL","SALARY_PREMIUM"];
  const rows=compile(keys);
  expect(readsMonthKeys(compile(["SALARY_TYPE_P3"]),salaryKeys)).toBe(true);
  const insuranceSalary=pii.encryptAmount(3456,{table:"SalaryProfile",column:"insuranceSalary"});
  const pay=salaryMonth([{...profile,lines,insuranceSalary}],end,pii,new Set(keys));
  const report=evaluateTemplateFormulas(rows,[{date:dec,source:null}],[dec],undefined,pay);
  expect(report.issues).toEqual([]);
  expect(keys.map((_,i)=>report.month["CHECK_"+i])).toEqual([1213,270,50,220,220,3456]);
});
it("does not re-credit December hours carried to January in the same cycle",()=>{
  const carry={field:"carriedOver",minutes:210,date:"2027-01-01"};
  const use={field:"used",minutes:60,date:"2027-01-03"};
  expect(compensationPeriod([credit,carry,use],"2026-12-10","2027-01-09","2027-01-09")).toMatchObject({COMPENSATORY_ADD:3.5,COMPENSATORY_REST:2.5});
});

it("allocates use to the approved leave date and credits to each overtime date across periods",()=>{
  const rows=[{field:"adjusted",amount:0.43,effectiveDate:null,createdAt:new Date(dec),requestId:"ot"},
    {field:"used",amount:0.13,effectiveDate:null,createdAt:new Date(dec),requestId:"leave"}];
  const moves=compensationMovements(2026,rows,new Map([
    ["ot",{type:"overtime",status:"approved",overtimeCreditSource:null,payload:{ranges:[{date:"2026-11-30",minutes:30},{date:"2026-12-12",minutes:180}]}}],
    ["leave",{type:"leave",status:"approved",overtimeCreditSource:null,payload:{days:[{date:"2026-12-13",minutes:60}]}}]
  ]),480,"Asia/Ho_Chi_Minh");
  expect(compensationPeriod(moves,dec,end,today)).toEqual({COMPENSATORY_BEGIN:0.5,COMPENSATORY_ADD:3,COMPENSATORY_USE:-1,COMPENSATORY_REST:2.5});
});

it("replays the six MONTH columns for both employees of Trial 555",()=>{
  const keys=["SALARY_ALLOW","SALARY_ALLOW_TAX","SALARY_ALLOW_NO_TAX","SALARY_ALLOW_93","SALARY_ALLOW_87","SALARY_TYPE_CB"];
  const formula=compile(keys);
  const lines=[line("basic",2726000),line("P1",1213000),line("93",131200,"allowance"),line("87",232300,"allowance")];
  const withPay=[{...profile,lines}];
  for(const [employees,expected] of [[withPay,[363500,0,363500,131200,232300,2726000]],[[],[0,null,null,0,0,0]]] as const){
    const pay=salaryMonth([...employees],end,pii,new Set(keys));
    const result=evaluateTemplateFormulas(formula,[{date:dec,source:null}],[dec],undefined,pay);
    expect(keys.map((_,i)=>result.month["CHECK_"+i])).toEqual(expected);
    expect(Object.keys(pay)).toEqual(keys);
  }
  const taxOnly=new Set(["SALARY_ALLOW_TAX"]);
  const taxed={...line("93",131200,"allowance"),component:{id:"93",code:"93",kind:"allowance",taxable:true}};
  expect(salaryMonth([{...profile,lines:[taxed]}],end,pii,new Set(keys))).toMatchObject({SALARY_ALLOW_TAX:131200,SALARY_ALLOW_NO_TAX:0});
  const zero=salaryMonth(withPay,end,pii,taxOnly);
  expect(zero).toEqual({SALARY_ALLOW_TAX:0});
  expect(evaluateTemplateFormulas(compile(["SALARY_ALLOW_TAX+1"]),[],[],undefined,zero).month.CHECK_0).toBe(1);
  expect(salaryMonth(withPay,dec,pii,taxOnly)).toEqual({SALARY_ALLOW_TAX:null});
});

it("matches Trial 556 across November and December with a signed debit and unrounded hours",()=>{
  const movements=[
    {date:"2026-11-30",field:"adjusted",minutes:150},
    {date:"2026-12-13",field:"adjusted",minutes:75},
    {date:"2026-12-10",field:"used",minutes:45}
  ];
  const november=compensationPeriod(movements,"2026-11-01","2026-11-30",today);
  const december=compensationPeriod(movements,dec,end,today);
  expect(november).toEqual({COMPENSATORY_BEGIN:0,COMPENSATORY_ADD:2.5,COMPENSATORY_USE:0,COMPENSATORY_REST:2.5});
  expect(december).toEqual({COMPENSATORY_BEGIN:2.5,COMPENSATORY_ADD:1.25,COMPENSATORY_USE:-0.75,COMPENSATORY_REST:3});
  const balance=compile(["COMPENSATORY_BEGIN+COMPENSATORY_ADD+COMPENSATORY_USE","COMPENSATORY_REST"]);
  for(const values of [november,december]){
    const result=evaluateTemplateFormulas(balance,[],[],undefined,values);
    expect(result.issues).toEqual([]);
    expect(result.month.CHECK_0).toBe(values.COMPENSATORY_REST);
    expect(result.month.CHECK_1).toBe(values.COMPENSATORY_REST);
  }
  expect(compensationPeriod(movements,"2026-12-11",end,today)).toEqual({COMPENSATORY_BEGIN:1.75,COMPENSATORY_ADD:1.25,COMPENSATORY_USE:0,COMPENSATORY_REST:3});
});

it("replays the 2h carry in Trial 557 without counting expired hours as usage",()=>{
  const row={requestId:null,effectiveDate:null,createdAt:new Date("2026-06-02"),amount:0.25};
  const entries=[{...row,field:"carriedOver"},{...row,field:"expired"}];
  const toMoves=(items:typeof entries)=>compensationMovements(2026,items,new Map(),480,"Asia/Ho_Chi_Minh",new Date("2026-03-31"));
  const moves=toMoves(entries);
  expect(moves.map(m=>m.date)).toEqual(["2026-01-01","2026-04-01"]);
  for(const [from,to,opening,rest] of [
    ["2026-01-01","2026-01-31",2,2],["2026-03-01","2026-03-31",2,2],
    ["2026-04-01","2026-04-30",2,0],["2026-05-01","2026-05-31",0,0]
  ] as const){
    expect(compensationPeriod(moves,from,to,today)).toEqual({COMPENSATORY_BEGIN:opening,COMPENSATORY_ADD:0,COMPENSATORY_USE:0,COMPENSATORY_REST:rest});
  }
  const explicit=compensationMovements(2026,[{...entries[1],effectiveDate:new Date("2026-05-02")}],new Map(),480,"Asia/Ho_Chi_Minh",new Date("2026-03-31"));
  expect(explicit[0].date).toBe("2026-05-02");
  expect(compensationPeriod([...moves,{date:"2026-04-05",field:"adjusted",minutes:90},{date:"2026-04-07",field:"used",minutes:30}],"2026-04-01","2026-04-30",today))
    .toEqual({COMPENSATORY_BEGIN:2,COMPENSATORY_ADD:1.5,COMPENSATORY_USE:-0.5,COMPENSATORY_REST:1});
});

it("resolves Trial allowance IDs once and keeps earlier prefixed expressions readable",()=>{
  const pay=salaryMonth([{...profile,lines:[
    line("SALARY_ALLOW_93",131200,"allowance"),line("87",232300,"allowance"),
  ]}],end,pii,new Set(["SALARY_ALLOW_93","SALARY_ALLOW_SALARY_ALLOW_93","SALARY_ALLOW_87","SALARY_ALLOW","SALARY_ALLOW_NO_TAX","SALARY_ALLOW_TAX"]));
  expect(pay).toEqual({SALARY_ALLOW_93:131200,SALARY_ALLOW_SALARY_ALLOW_93:131200,SALARY_ALLOW_87:232300,SALARY_ALLOW:363500,SALARY_ALLOW_NO_TAX:363500,SALARY_ALLOW_TAX:0});
  const result=evaluateTemplateFormulas(compile(["SALARY_ALLOW_93+SALARY_ALLOW_87","SALARY_ALLOW_SALARY_ALLOW_93"]),[],[],undefined,pay);
  expect(result.month).toMatchObject({CHECK_0:363500,CHECK_1:131200});
});
it("never confuses a component name with the payroll tax totals",()=>{
  const taxable={...line("NO_TAX",345,"allowance"),component:{id:"a",kind:"allowance",code:"NO_TAX",taxable:true}};
  const pay=salaryMonth([{...profile,lines:[line("TAX",123,"allowance"),taxable]}],end,pii,new Set(["SALARY_ALLOW_TAX","SALARY_ALLOW_NO_TAX","SALARY_ALLOW","SALARY_ALLOW_CODE_TAX","SALARY_ALLOW_CODE_NO_TAX"]));
  expect(pay).toEqual({SALARY_ALLOW:468,SALARY_ALLOW_TAX:345,SALARY_ALLOW_NO_TAX:123,SALARY_ALLOW_CODE_TAX:123,SALARY_ALLOW_CODE_NO_TAX:345});
});

it("matches the separate opening salary types and closing gross of Trial 558",()=>{
  const first={effectiveFrom:new Date(dec),effectiveTo:new Date("2026-12-11"),lines:[line("basic",3121312)]};
  const middle={effectiveFrom:new Date("2026-12-12"),effectiveTo:new Date("2026-12-12"),lines:[line("basic",3121312),line("P1",1312555)]};
  const last={...profile,lines:[line("basic",4141313),line("P1",1312555)]};
  const keys=new Set(["SALARY_REAL","SALARY_TYPE_P1","SALARY_TYPE_CB","DATE_CHANGE_SALARY"]);
  const rows=[last,middle,first];
  expect(salaryMonth([{...middle,effectiveTo:null},first],end,pii,keys,dec)).toEqual({
    SALARY_REAL:3121312,SALARY_TYPE_P1:0,SALARY_TYPE_CB:3121312,DATE_CHANGE_SALARY:"2026-12-12"
  });
  expect(salaryMonth(rows,end,pii,keys,dec)).toEqual({
    SALARY_REAL:4141313,SALARY_TYPE_P1:0,SALARY_TYPE_CB:3121312,DATE_CHANGE_SALARY:today
  });
  for(const start of [today,"2027-01-01"]){
    expect(salaryMonth(rows,"2027-01-31",pii,keys,start)).toEqual({
      SALARY_REAL:4141313,SALARY_TYPE_P1:1312555,SALARY_TYPE_CB:4141313,DATE_CHANGE_SALARY:today
    });
  }
  expect(salaryMonth(rows,end,pii,keys,"2026-12-12")).toMatchObject({SALARY_TYPE_P1:1312555,SALARY_TYPE_CB:3121312});
  expect(salaryMonth([last],end,pii,keys,dec)).toMatchObject({SALARY_TYPE_P1:1312555,SALARY_TYPE_CB:4141313});
});

it("does not read unrelated closing components for a salary type or revive expired amounts",()=>{
  const old={...profile,effectiveFrom:new Date(dec),effectiveTo:new Date("2026-12-12"),lines:[line("basic",310)]};
  const current={...profile,lines:[{...line("basic",410),amount:"unreadable"}]};
  const keys=new Set(["SALARY_TYPE_CB"]);
  expect(salaryMonth([current,old],end,pii,keys,dec)).toEqual({SALARY_TYPE_CB:310});
  expect(salaryMonth([old],end,pii,keys,today)).toEqual({SALARY_TYPE_CB:0});
  expect(salaryMonth([profile,old],end,pii,keys,today)).toEqual({SALARY_TYPE_CB:0});
});

it("Trial 560 pairs allowance dates and amounts, preserving empty dates and numeric display columns",()=>{
  const keys=["SALARY_ALLOW_93","SALARY_ALLOW_87","ALLOW_CHANGE_87","MONTH!ALLOW_CHANGE_93"];
  const rows=compile(keys);
  const requested=new Set([...keys.slice(0,3),"ALLOW_CHANGE_93"]);
  expect(readsMonthKeys(compile(["MONTH!ALLOW_CHANGE_93"]),salaryKeys)).toBe(true);
  const lines=[line("SALARY_ALLOW_93",131200,"allowance"),line("87",232300,"allowance")];
  const profiles=[{...profile,lines}];
  for(const [people,expected] of [[profiles,[131200,232300,today,today]],[[],[0,0,null,null]]] as const){
    const values=salaryMonth([...people],end,pii,requested,dec);
    const result=evaluateTemplateFormulas(rows,[],[],undefined,values);
    expect(result.issues).toEqual([]);
    expect(keys.map((_,i)=>result.month["CHECK_"+i])).toEqual(expected);
  }
  const noAmounts={decryptAmount:jest.fn()};
  const dateOnly=salaryMonth(profiles,end,noAmounts as never,new Set(["ALLOW_CHANGE_87"]),dec);
  expect(dateOnly).toEqual({ALLOW_CHANGE_87:today});
  expect(noAmounts.decryptAmount).not.toHaveBeenCalled();
  expect(salaryMonth(profiles,dec,pii,new Set(["ALLOW_CHANGE_87"]),dec)).toEqual({ALLOW_CHANGE_87:null});
});

it("replays Trial 575 bank arithmetic and missing salary comparisons without converting display values",()=>{
  const inputs={BANK_ID:"18",BANK_CODE:"0",SALARY_REAL:null,SALARY_TYPE_CB:0};
  const check=(...keys:string[])=>evaluateTemplateFormulas(compile(keys),[],[],undefined,inputs);
  const bank=check("BANK_ID","BANK_CODE","BANK_ID+1","BANK_CODE+1","IF(BANK_ID=18,1,2)","IF(BANK_CODE=0,1,2)");
  expect(bank.month).toMatchObject({CHECK_0:"18",CHECK_1:"0",CHECK_2:19,CHECK_3:1,CHECK_4:1,CHECK_5:1});
  expect(bank.issues).toEqual([]);
  const pay=check("SALARY_REAL","IF(SALARY_REAL=0,1,2)","IF(SALARY_REAL<0,1,2)","IFERROR(SALARY_REAL+1,42)","SALARY_TYPE_CB+1");
  expect(pay.month).toMatchObject({CHECK_0:null,CHECK_1:2,CHECK_2:1,CHECK_3:42,CHECK_4:1});
  expect(pay.issues).toEqual([]);
  expect(check("SALARY_REAL+1").issues).toHaveLength(1);
  inputs.BANK_CODE="003";
  expect(check("BANK_CODE",'IF(BANK_CODE="003",1,2)').month).toMatchObject({CHECK_0:"003",CHECK_1:1});
});

it("replays Trial 580 salary changes independently of the position filter and the P1 amount",()=>{
  const monthly=compile(["SALARY_REAL","SALARY_TYPE_CB","SALARY_TYPE_P1"]);
  const rows=[
    {effectiveFrom:new Date(dec),effectiveTo:null,lines:[line("cb",4151223),line("P1",3151219)]},
    {effectiveFrom:new Date("2026-11-01"),effectiveTo:new Date("2026-11-30"),lines:[line("basic",2151217)]}
  ];
  for(const [start,finish,gross,p1] of [["2026-11-01","2026-11-30",2151217,0],[dec,end,4151223,3151219]] as const){
    const source=salaryMonth(rows,finish,pii,undefined,start);
    const report=evaluateTemplateFormulas(monthly,[{date:start,source:null}],[start],undefined,source);
    expect(report.issues).toEqual([]);
    expect(report.month).toMatchObject({CHECK_0:gross,CHECK_1:gross,CHECK_2:p1});
  }
});

it("LV-39 Trial 4013 carries raw hours across months before the one-decimal balance display", () => {
  const entries = [
    { date: "2026-11-27", field: "adjusted", minutes: 1.25 * 60 },
    { date: "2026-12-01", field: "adjusted", minutes: 0.75 * 60 },
    { date: "2026-12-02", field: "adjusted", minutes: 0.33 * 60 }
  ];
  const november = compensationPeriod(entries, "2026-11-01", "2026-11-30", today);
  const december = compensationPeriod(entries, dec, end, today);
  expect(november.COMPENSATORY_REST).toBe(1.25);
  expect(december).toEqual({ COMPENSATORY_BEGIN: 1.25, COMPENSATORY_ADD: 1.08, COMPENSATORY_USE: 0, COMPENSATORY_REST: 2.33 });
  expect(compensationPeriod(entries, "2026-01-01", end, today).COMPENSATORY_REST).toBe(2.33);
  expect([december.COMPENSATORY_BEGIN, december.COMPENSATORY_ADD, december.COMPENSATORY_REST]
    .map(hours => Number(hours?.toFixed(1)))).toEqual([1.3, 1.1, 2.3]);
  const restored = entries.map(entry => ({ ...entry, minutes: 0 }));
  expect(compensationPeriod(restored, dec, end, today).COMPENSATORY_REST).toBe(0);
});
