import {compileTemplateFormulas,evaluateTemplateFormulas,type TemplateFormulaRow} from "./attendance-template-formulas";
const row=(patch:Partial<TemplateFormulaRow>):TemplateFormulaRow=>({scope:"SHIFTS",kind:"column",key:"ALLOWANCE",label:"Phụ cấp",expression:"IF(WORKHOUR >= 6,1,0)",result:"number",personal:true,company:true,description:"",...patch});
const source={shiftId:"s",workedMinutes:480,workUnits:1,paidLeaveUnits:0,lateMinutes:3,earlyMinutes:0,status:"late",overtimeMinutes:120,flags:[],policySnapshot:null};
const dates=["2026-12-01","2026-12-02","2026-12-03"];
describe("template formula evaluation",()=>{
 it("uses each actual shift, daily aggregation and a month total regardless of declaration order",()=>{
  const compiled=compileTemplateFormulas([row({scope:"MONTH",key:"TOTAL",expression:"SUM(DATES!DAILY)"}),row({scope:"DATES",key:"DAILY",expression:"SUM(SHIFTS!ALLOWANCE)+SUM(OVERTIMES!OT_ALLOWANCE)"}),row({}),row({scope:"OVERTIMES",key:"OT_ALLOWANCE",expression:"IF(OVERTIME_MINUTES >= 120,1,0)"})]);
  const result=evaluateTemplateFormulas(compiled,[{date:dates[0],source:{...source,policySnapshot:{shiftParts:[{...source,workedMinutes:240},{...source,workedMinutes:420}]}}},{date:dates[1],source:null}],dates);
  expect(result.days[0].values?.DAILY).toBe(2);expect(result.month.TOTAL).toBe(2);
  expect(result.days[0].columns?.["SHIFTS!ALLOWANCE"]).toBe("0 | 1");expect(result.days[1].values).toBeNull();expect(result.issues).toEqual([]);
 });
 it("AT-51: OUTSIDE_MINUTE per shift and summed for the day",()=>{
  const compiled=compileTemplateFormulas([row({key:"OUT",expression:"OUTSIDE_MINUTE"}),row({scope:"DATES",key:"OUT_DAY",expression:"OUTSIDE_MINUTE"})]);
  const result=evaluateTemplateFormulas(compiled,[{date:dates[0],source:{...source,policySnapshot:{shiftParts:[{...source,outsideMinutes:30},{...source,outsideMinutes:15}]}}},{date:dates[1],source:{...source,policySnapshot:{shiftParts:[source]}}}],dates);
  expect(result.days[0].columns?.["SHIFTS!OUT"]).toBe("30 | 15");expect(result.days[0].values?.OUT_DAY).toBe(45);
  expect(result.days[1].values?.OUT_DAY).toBe(0);expect(result.issues).toEqual([]);
 });
 it("sorts same-table dependencies, allows text, preserves literals which look like a range",()=>{
  const result=evaluateTemplateFormulas(compileTemplateFormulas([row({key:"LABEL",expression:'IF(ALLOWANCE=1,"SUM(DATES!X)","No")',result:"text"}),row({})]),[{date:dates[0],source}],dates);
  expect(result.days[0].columns?.["SHIFTS!LABEL"]).toBe("SUM(DATES!X)");
 });
 it("rejects cycles, duplicate keys, invalid cross-scope references and unknown source variables",()=>{
  expect(()=>compileTemplateFormulas([row({key:"A",expression:"B+1"}),row({key:"B",expression:"A+1"})])).toThrow("phụ thuộc vòng");
  expect(()=>compileTemplateFormulas([row({}),row({})])).toThrow("Trùng từ khóa");
  expect(()=>compileTemplateFormulas([row({expression:"SUM(DATES!WORKDAY)"})])).not.toThrow();
  expect(()=>compileTemplateFormulas([row({kind:"formula",key:"CAL_WORKDAY",expression:"SUM(DATES!WORKDAY)"})])).toThrow("phụ thuộc vòng");
  expect(()=>compileTemplateFormulas([row({expression:"SALARY/30"})])).toThrow("SALARY");
  expect(()=>compileTemplateFormulas([row({key:"RANGE_0"})])).toThrow("hệ thống");
  expect(()=>compileTemplateFormulas([row({expression:"FETCH(1)"})])).toThrow("chưa được hỗ trợ");
 });
 it("does not fabricate source parts or convert a runtime failure to zero",()=>{
  const result=evaluateTemplateFormulas(compileTemplateFormulas([row({}),row({scope:"MONTH",key:"TOTAL",expression:"SUM(SHIFTS!ALLOWANCE)"})]),[{date:dates[0],source:{...source,flags:["multiple_shifts"]}}],dates);
  expect(result.month.TOTAL).toBeNull();expect(result.issues.join(" ")).toContain("dữ liệu");
  const invalid=evaluateTemplateFormulas(compileTemplateFormulas([row({expression:"1/0"})]),[{date:dates[0],source}],dates);
  expect(invalid.days[0].columns?.["SHIFTS!ALLOWANCE"]).toBeNull();expect(invalid.issues[0]).toContain("chia cho 0");
 });
 it("overrides computed work/meal only in template results, leaves raw sources untouched",()=>{
  const result=evaluateTemplateFormulas(compileTemplateFormulas([row({kind:"formula",key:"CAL_WORKDAY",expression:"WORKDAY/2"}),row({kind:"formula",key:"CAL_MEALDAY",expression:"IF(WORKHOUR >= 6,1,0)"})]),[{date:dates[0],source}],dates);
  expect(result.days[0].values).toMatchObject({CAL_WORKDAY_SHIFT:0.5,CAL_WORKDAY_OVERTIME:0.25});
  expect(result.month.CAL_WORKDAY).toBe(0.75);expect(result.days[0].meal).toEqual({shift:1,overtime:0,total:1});expect(source.workUnits).toBe(1);
 });
 it("AT-37 Trial 585 evaluates 31 daily meals without making blank dates worked days",()=>{
  const monthDates=Array.from({length:31},(_,i)=>"2026-12-"+String(i+1).padStart(2,"0"));
  const result=evaluateTemplateFormulas(compileTemplateFormulas([
    row({scope:"DATES",kind:"formula",key:"CAL_MEALDAY",expression:"=3"}),
    row({scope:"DATES",kind:"formula",key:"CAL_WORKDAY",expression:"=1"})
  ]),monthDates.map((date,i)=>({date,source:i===9?source:null})),monthDates);
  expect(result.month.CAL_MEALDAY).toBe(93);
  expect(result.month.CAL_WORKDAY).toBe(1);
  expect(result.days[30]).toMatchObject({values:null,meal:{shift:0,overtime:0,total:3}});
  expect(result.issues).toEqual([]);
 });
 it("supports an explicit month meal override independently from the default sum",()=>{
  const result=evaluateTemplateFormulas(compileTemplateFormulas([row({scope:"MONTH",kind:"formula",key:"CAL_MEALDAY",expression:"7"})]),[{date:dates[0],source}],dates);
  expect(result.month.CAL_MEALDAY).toBe(7);
 });
 it("retains legacy meals and counts cycle calendar days while missing attendance remains blank",()=>{
  const result=evaluateTemplateFormulas(compileTemplateFormulas([row({scope:"MONTH",key:"STANDARD",expression:"TOTAL_DAY-TOTAL_SUNDAY"})]),[{date:dates[0],source},{date:dates[1],source:null}],dates,{shift:()=>1,overtime:()=>1});
  expect(result.month.STANDARD).toBe(3);expect(result.days[0].meal?.total).toBe(2);expect(result.days[1].values).toBeNull();
 });
});

describe("approved request and punch formula scopes",()=>{
 it("aggregates actual source records even without an AttendanceDay",()=>{
  const base={kind:"column" as const,result:"number" as const,label:"QA",personal:false,company:true,description:""};
  const rows=compileTemplateFormulas([
   {...base,scope:"MEETINGS",key:"COMPANY_MINUTES",expression:"IF(HAS_SALARY=1,APPROVED_MINUTE,0)"},
   {...base,scope:"MONTH",key:"ABSENCE_MINUTES",expression:"SUM(MEETINGS!COMPANY_MINUTES)"},
   {...base,scope:"MONTH",key:"TRIP_DAYS",expression:"SUM(MISSIONS!ROW_COUNT)"},
   {...base,scope:"MONTH",key:"PUNCH_COUNT",expression:"SUM(CHECKINOUTS!ROW_COUNT)"}
  ]);
  const date="2026-12-01";
  const report=evaluateTemplateFormulas(rows,[{date,source:null}],[date],undefined,{},new Map([[date,{MEETINGS:[{HAS_SALARY:1,APPROVED_MINUTE:120},{HAS_SALARY:0,APPROVED_MINUTE:45}],MISSIONS:[{ROW_COUNT:1}],CHECKINOUTS:[{ROW_COUNT:1},{ROW_COUNT:1}]}]]));
  expect(report.month).toMatchObject({ABSENCE_MINUTES:120,TRIP_DAYS:1,PUNCH_COUNT:2});
  expect(report.issues).toEqual([]);
 });
 it("does not permit overriding calculated attendance fields on a source-only table",()=>{
  expect(()=>compileTemplateFormulas([{scope:"MEETINGS",kind:"column",key:"CAL_WORKDAY",label:"QA",expression:"1",result:"number",personal:false,company:false,description:""}])).toThrow("đã được hệ thống sử dụng");
 });
});

describe("personal/company totals preserve source cardinality",()=>{
 it("adds numeric shift values across multiple shifts instead of parsing the joined display string",()=>{
  const compiled=compileTemplateFormulas([row({key:"HOURS",expression:"WORKHOUR"}),row({key:"TEXT",expression:'"Ca"',result:"text"})]);
  const result=evaluateTemplateFormulas(compiled,[{date:dates[0],source:{...source,policySnapshot:{shiftParts:[{...source,workedMinutes:240},{...source,workedMinutes:420}]}}}],dates);
  expect(result.days[0].columns["SHIFTS!HOURS"]).toBe("4 | 7");
  expect(result.columnTotals["SHIFTS!HOURS"]).toBe(11);
  expect(result.columnTotals["SHIFTS!TEXT"]).toBe("Ca | Ca");
 });
 it("keeps an error total null rather than treating an invalid source as zero",()=>{
  const result=evaluateTemplateFormulas(compileTemplateFormulas([row({key:"BAD",expression:"1/0"})]),[{date:dates[0],source}],dates);
  expect(result.columnTotals["SHIFTS!BAD"]).toBeNull();expect(result.issues.join(" ")).toContain("chia cho 0");
 });
});
it("keeps optional payroll OT classifications null for old ambiguous data, reporting only when explicitly used",()=>{
 const unchanged=evaluateTemplateFormulas([], [{date:dates[0],source}],dates);
 expect(unchanged.issues).toEqual([]);expect(unchanged.month.CAL_HOUR_OVERTIME_SHIFTDAY).toBeNull();
 const explicit=evaluateTemplateFormulas(compileTemplateFormulas([row({scope:"MONTH",key:"MY_OT",expression:"CAL_HOUR_OVERTIME_SHIFTDAY"})]),[{date:dates[0],source}],dates);
 expect(explicit.issues.join(" ")).toContain("Thiếu dữ liệu");expect(explicit.month.MY_OT).toBeNull();
});

describe("Trial MONTH constant cells",()=>{
 it("keeps unprefixed expressions literal even with a numeric display type, and evaluates explicit '='",()=>{
  const constant=(key:string,expression:string)=>row({scope:"MONTH",kind:"constant",key,expression});
  const result=evaluateTemplateFormulas(compileTemplateFormulas([
   constant("LITERAL","TOTAL_DAY*100+TOTAL_SATURDAY"),constant("TEXT","SUM(DATES!NOT_A_KEY)"),
   constant("VALUE","42"),constant("CALCULATED","=TOTAL_DAY*100+TOTAL_SATURDAY"),
   {...constant("QUOTED",'"Hello"'),result:"text"},constant("ZERO","0"),
  ]),[],dates);
  expect(result.month).toMatchObject({LITERAL:"TOTAL_DAY*100+TOTAL_SATURDAY",TEXT:"SUM(DATES!NOT_A_KEY)",VALUE:42,CALCULATED:300,QUOTED:'"Hello"',ZERO:0});
  expect(result.issues).toEqual([]);
 });
 it("retains dependency and runtime validation for expressions which start with '='",()=>{
  expect(()=>compileTemplateFormulas([row({scope:"MONTH",kind:"constant",expression:"=UNKNOWN"})])).toThrow("UNKNOWN");
  const result=evaluateTemplateFormulas(compileTemplateFormulas([row({scope:"MONTH",kind:"constant",expression:"=1/0"})]),[],dates);
  expect(result.month.ALLOWANCE).toBeNull();expect(result.issues.join(" ")).toContain("chia cho 0");
 });
});
