import {monthlyFieldName} from "./attendance-template-month-inputs";
import {normalizeEmployeeField,normalizeEmployeeFieldValue} from "../employee-fields/employee-field-values";
import {definitionKey,employeeCustomValueKey} from "../employee-fields/employee-field-keys";
import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {ConfigService} from "@nestjs/config";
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

describe("AT-27 Trial 576 bank values",()=>{
  it.each([
    ["46","","Ngân hàng Ngoại thương Việt Nam","Joint Stock Commercial Bank for Foreign Trade of Vietnam"],
    ["76","","",""],
    ["87","","Ngân hàng Bangkok","Bangkok Bank Public Company Limited"],
    ["007","","",""],
    ["007","QA international","","QA international"],
    ["","","Ngân hàng Á Châu","Asia Commercial Joint Stock Bank"]
  ])("resolves a monthly ID %s before the current profile and limits output to requested keys",async(id,custom,label,international)=>{
    const pii=new PiiCipherService(new ConfigService({PII_ENCRYPTION_KEY:Buffer.alloc(32,17).toString("base64")}));
    const def=normalizeEmployeeField({type:"tableplus",name:monthlyFieldName,children:[
      {name:"MONTH",type:"monthyear"},{name:"BANK_ID",type:"char"},{name:"BANK_INTERNATIONAL_NAME",type:"char"}
    ]});
    const cells=["2026-12",id,custom];
    const stored=normalizeEmployeeFieldValue(def,[Object.fromEntries(def.children.map((c,i)=>[c.id!,cells[i]]))]);
    const field={id:"field",definition:pii.encrypt(JSON.stringify(def),definitionKey),
      values:[{employeeId:"b",value:pii.encrypt(JSON.stringify(stored),employeeCustomValueKey("b","field"))}]};
    const db={employeeField:{findMany:async()=>[field]},employeeBankAccount:{findMany:async()=>[{employeeId:"b",bankName:"ACB"}]}} as unknown as Parameters<typeof loadProfileInputs>[0];
    const read=async(...requested:string[])=>(await loadProfileInputs(db,["b"],new Set(requested),"2026-12-01","2026-12-31",{month:"2026-12",pii})).get("b");
    expect(await read("BANK_INTERNATIONAL_NAME")).toEqual({BANK_INTERNATIONAL_NAME:international});
    expect(await read("BANK_NAME")).toEqual({BANK_NAME:label});
    expect(await read("BANK_NAME","BANK_ID","BANK_INTERNATIONAL_NAME")).toEqual({
      BANK_ID:id||"18",BANK_NAME:label,BANK_INTERNATIONAL_NAME:international
    });
  });
});
