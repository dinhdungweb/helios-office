import {compileTemplateFormulas,evaluateTemplateFormulas} from "./attendance-template-formulas";
import {loadProfileInputs,profileReferences,profileValues} from "./attendance-template-profile";
import {requiresProtectedReport} from "./attendance-template-protected";

const keys=new Set(["JOB_OUT_REASON","GENDER","EMAIL","BIRTHDAY","MOBILE","NATIONALITY","COEFFICIENT","COST_CENTER"]);
const row=(expression:string,key="TEST",scope="MONTH")=>({
  scope,key,label:key,expression,result:"number",kind:"column",personal:false,company:true,description:""
});
describe("AT-26/27 profile sources, Trial 570",()=>{
  it("distinguishes empty text, other gender and numeric zero",()=>{
    expect(profileValues(keys,{email:"pii:v1:secret",birthDate:"31/02/2024",skillCoefficient:"none"}))
      .toEqual({EMAIL:"",GENDER:"Khác",NATIONALITY:"",MOBILE:"",BIRTHDAY:"",JOB_OUT_REASON:"",COEFFICIENT:0,COST_CENTER:""});
  });
  it("preserves leading zeros and dates in direct references, and computes with coefficients",()=>{
    const data={gender:"female",birthDate:"21/03/1990",nationality:"Việt Nam",phone:"0900000000",
      email:"test@example.invalid",skillCoefficient:"1.15",syncCode:"0012",bankAccount:"never"};
    const rows=compileTemplateFormulas([...Array.from(keys,(key,i)=>row((i%2?"=MONTH!":"=")+key,"QA_"+key)),row("COEFFICIENT*8")]);
    expect(profileReferences(rows)).toEqual(keys);
    expect(requiresProtectedReport(rows)).toBe(true);
    const inputs=profileValues(keys,data,"QA");
    expect(inputs).toEqual({EMAIL:data.email,GENDER:"Nữ",NATIONALITY:"Việt Nam",MOBILE:data.phone,
      BIRTHDAY:"1990-03-21",JOB_OUT_REASON:"QA",COEFFICIENT:1.15,COST_CENTER:"0012"});
    const results=evaluateTemplateFormulas(rows,[],[],undefined,inputs);
    for(const key of keys)expect(results.month["QA_"+key]).toEqual(inputs[key]);
    expect(results.month.TEST).toBe(9.2);
  });
  it("protects nested cross-table references but leaves local columns and literal strings alone",()=>{
    const rows=compileTemplateFormulas([row("IF(MONTH!COEFFICIENT>1,1,0)","DAILY","DATES")]);
    expect(requiresProtectedReport(rows)).toBe(true);
    const local=compileTemplateFormulas([row("4","EMAIL"),row("EMAIL*2"),{...row("MOBILE","NOTE"),kind:"constant",result:"text"}]);
    expect(requiresProtectedReport(local)).toBe(false);
    expect(evaluateTemplateFormulas(local,[],[]).month.TEST).toBe(8);
  });
  it("reads only requested sources within the selected employees and period",async()=>{
    const employee={findMany:jest.fn()},employeeTermination={findMany:jest.fn().mockResolvedValue([{employeeId:"b",reason:"QA"}])};
    const db={employee,employeeTermination} as unknown as Parameters<typeof loadProfileInputs>[0];
    expect((await loadProfileInputs(db,["b"],new Set(),"2026-12-01","2026-12-31")).size).toBe(0);
    expect(employeeTermination.findMany).not.toHaveBeenCalled();
    const rows=await loadProfileInputs(db,["b"],new Set(["JOB_OUT_REASON"]),"2026-12-01","2026-12-31");
    expect(employee.findMany).not.toHaveBeenCalled();
    expect(employeeTermination.findMany.mock.calls[0][0].where).toEqual({
      employeeId:{in:["b"]},completedAt:{not:null},cancelledAt:null,
      lastWorkingDate:{gte:new Date("2026-12-01"),lte:new Date("2026-12-31")}
    });
    expect(rows.get("b")).toEqual({JOB_OUT_REASON:"QA"});
  });
});
