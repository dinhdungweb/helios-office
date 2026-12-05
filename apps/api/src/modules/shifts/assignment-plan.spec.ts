import { effectivePlanDay, matchesCondition, planDayFor, validatePlan, type PlanConfig, type StoredPlan } from "./assignment-plan";
const person = { id:"qa",departmentId:"dep",positionId:"pos",jobTitleId:"job",code:"QA",startDate:"2026-01-01",endDate:null };
const config = (patch: Partial<PlanConfig> = {}): PlanConfig => ({ kind:"groups",category:"regular",mode:"weekly",from:"2026-12-01",to:null,cycle:3,conditions:[[{field:"jobTitleId",operator:"in",values:["job"]}]],rows:[{employeeIds:[],date:"2026-12-01",slots:{mon:["a","b"],"sat-odd":["off"],"sat-even":["cancel"]}}],fileIds:[],...patch });
const plan = (c:PlanConfig, patch:Partial<StoredPlan> = {}): StoredPlan => ({id:"plan",title:"QA plan",config:c,scope:{level:"company"},updatedAt:new Date("2026-12-05"),...patch});
describe("AT-31 saved assignment rules", () => {
  it("resolves an open-ended rule years later without expanding stored cells", () => { const c=validatePlan(config()); expect(planDayFor([plan(c)],person,"2029-12-03","2029-12-01")?.shiftIds).toEqual(["a","b"]); });
  it("uses AND inside each group and OR between nonempty groups", () => { const p=plan(config({conditions:[[{field:"departmentId",operator:"in",values:["other"]},{field:"jobTitleId",operator:"in",values:["job"]}],[],[{field:"code",operator:"eq",values:["QA"]}]]})); expect(planDayFor([p],person,"2026-12-07","2026-12-05")).toBeDefined(); expect(planDayFor([p],{...person,code:"OTHER"},"2026-12-07","2026-12-05")).toBeUndefined(); });
  it("keeps future matching employees inside the creator's saved scope", () => { const p=plan(config(),{scope:{level:"department",departmentIds:["dep"],employeeIds:[]}}); expect(planDayFor([p],{...person,departmentId:"foreign"},"2026-12-07","2026-12-05")).toBeUndefined(); });
  it("honors employment dates and newer explicit assignments", () => { const p=plan(config()); expect(planDayFor([p],{...person,startDate:"2027-01-01"},"2026-12-07","2026-12-05")).toBeUndefined(); expect(effectivePlanDay([p],person,"2026-12-07","2026-12-05",{updatedAt:new Date("2026-12-06")})).toBeUndefined(); expect(effectivePlanDay([p],person,"2026-12-07","2026-12-05",{updatedAt:new Date("2026-12-04")})).toBeDefined(); });
  it("resolves fixed, cycle, date range and the two Saturday options", () => {
    expect(planDayFor([plan(config())],person,"2026-12-05","2026-12-05")?.kind).toBe("off"); expect(planDayFor([plan(config())],person,"2026-12-12","2026-12-05")?.kind).toBe("cancel");
    for(const [mode,slots] of [["fixed",{fixed:["a"]}],["cycle",{"0":["a"]}],["range",{"2026-12-07":["a"]}]] as const) { const c=config({mode,from:"2026-12-07",to:"2026-12-10",rows:[{employeeIds:["qa"],date:"2026-12-07",slots:Object.fromEntries(Object.entries(slots).map(([k,v])=>[k,[...v]]))}]}); expect(planDayFor([plan(c)],person,"2026-12-07","2026-12-05")?.shiftIds).toEqual(["a"]); }
  });
  it("stores mobile destination and automatic attendance per row", () => { const c=config({kind:"mobile",mode:"fixed",to:"2026-12-07",rows:[{employeeIds:["qa"],date:"2026-12-07",slots:{fixed:["a"]},departmentId:"support",positionId:"support-pos",autoAttendance:true}]}); expect(planDayFor([plan(validatePlan(c))],person,"2026-12-07","2026-12-05")).toMatchObject({departmentId:"support",positionId:"support-pos",autoAttendance:true}); });
  it("validates required ends, contradictory specials, incomplete dates and empty schedules", () => {
    expect(()=>validatePlan(config({mode:"range"}))).toThrow(); expect(()=>validatePlan(config({kind:"mobile",mode:"weekly"}))).toThrow(); expect(()=>validatePlan(config({rows:[{employeeIds:[],date:"2026-12-01",slots:{mon:["a","off"]}}]}))).toThrow(); expect(()=>validatePlan(config({conditions:[[{field:"startDate",operator:"between",values:["2026-12-01"]}]]}))).toThrow(); expect(()=>validatePlan(config({rows:[{employeeIds:[],date:"2026-12-01",slots:{}}]}))).toThrow();
  });
  it("evaluates relative dates at runtime", () => { expect(matchesCondition(person,{field:"startDate",operator:"current_year",values:[]},"2026-12-05")).toBe(true); expect(matchesCondition(person,{field:"startDate",operator:"next_year",values:[]},"2026-12-05")).toBe(false); expect(matchesCondition({...person,startDate:"2026-12-04"},{field:"startDate",operator:"current_week",values:[]},"2026-12-05")).toBe(true); });
});

it("evaluates date conditions in the company time zone",()=>{
 expect(matchesCondition({...person,startDate:new Date("2026-12-06T17:00:00Z")},{field:"startDate",operator:"eq",values:["2026-12-07"]},"2026-12-05")).toBe(true);
});

it("rejects malformed nested JSON as a validation error",()=>{
 expect(()=>validatePlan(config({conditions:[[null as never]]}))).toThrow("Điều kiện");
 expect(()=>validatePlan(config({rows:[null as never]}))).toThrow("nhân sự");
});
