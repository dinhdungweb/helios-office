import {ConfigService} from "@nestjs/config";
import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {definitionKey,employeeCustomValueKey} from "../employee-fields/employee-field-keys";
import {normalizeEmployeeField,normalizeEmployeeFieldValue} from "../employee-fields/employee-field-values";
import {monthInputLabels,monthInputReader,monthlyFieldName} from "./attendance-template-month-inputs";
import {compileTemplateFormulas,evaluateTemplateFormulas} from "./attendance-template-formulas";
import {profileReferences} from "./attendance-template-profile";
import {requiresProtectedReport} from "./attendance-template-protected";

const keys=new Set(Object.keys(monthInputLabels));
const calculate=(expressions:string[],values:Record<string,string|number|null>)=>{
  const rows=compileTemplateFormulas(expressions.map((expression,i)=>({scope:"MONTH",kind:"constant",
    key:"QA_"+i,label:"QA",expression:"="+expression,result:"number",personal:false,company:true,description:""})));
  return evaluateTemplateFormulas(rows,[],[],undefined,values);
};
function source(data:Record<string,string>[]){
  const pii=new PiiCipherService(new ConfigService({PII_ENCRYPTION_KEY:Buffer.alloc(32,17).toString("base64")}));
  const def=normalizeEmployeeField({type:"tableplus",name:monthlyFieldName,children:[
    {name:"Tháng",english:{name:"MONTH"},type:"monthyear"},{name:"CRM_MONEY",type:"money"},
    {name:"INCOME_MONEY",type:"real"},{name:"BANK_CODE",type:"char"},{name:"PREMIUM_CARD",type:"char"},
    {name:"WORK_HOUR_DAY",type:"real"},{name:"CRM_CONTRACT",type:"integer"}
  ]});
  const rows=data.map(record=>Object.fromEntries(def.children.map(c=>[c.id!,record[c.english?.name||c.name]])));
  const stored=normalizeEmployeeFieldValue(def,rows);
  const field={id:"field",definition:pii.encrypt(JSON.stringify(def),definitionKey),
    values:[{employeeId:"b",value:pii.encrypt(JSON.stringify(stored),employeeCustomValueKey("b","field"))}]};
  const findMany=jest.fn().mockResolvedValue([field]);
  const db={employeeField:{findMany}} as unknown as Parameters<typeof monthInputReader>[0];
  return {findMany,field,read:(k=keys)=>monthInputReader(db,["b"],k,"2027-01",pii)};
}
describe("AT-27 Trial 571 monthly input semantics",()=>{
  it("reads previous December, preserves zero, masks the insurance card and keeps bank codes as text",async()=>{
    const {read,findMany}=source([{MONTH:"2025-12",CRM_MONEY:"99"},{MONTH:"2026-12",CRM_MONEY:"525",INCOME_MONEY:"470.25"},
      {MONTH:"2027-01",CRM_MONEY:"700",INCOME_MONEY:"0",WORK_HOUR_DAY:"7.5",BANK_CODE:"003",PREMIUM_CARD:"TEST1234"}]);
    const values=(await read())("b",false);
    expect(findMany.mock.calls[0][0].select.values.where).toEqual({employeeId:{in:["b"]}});
    expect(values).toMatchObject({CRM_MONEY_LAST:525,INCOME_MONEY_LAST:470.25,INCOME_MONEY:0,BANK_CODE:"003",PREMIUM_CARD:"•••• 1234"});
    expect(calculate(["CRM_MONEY-CRM_MONEY_LAST","MONTH!WORK_HOUR_DAY*5","PREMIUM_CARD","BANK_CODE"],values).month)
      .toMatchObject({QA_0:175,QA_1:37.5,QA_2:"•••• 1234",QA_3:"003"});
  });
  it("distinguishes no account from a linked account and missing inputs from zero",async()=>{
    const {read,findMany}=source([]);
    findMany.mockResolvedValue([]);
    const input=await read();
    for(const linked of [false,true]){
      const values=input("b",linked);
      expect(values).toMatchObject({CRM_MONEY:"",WORK_HOUR_DAY:0,BANK_CODE:"0",FINANCE_ADVANCE_MONEY:linked?0:""});
      const formulas=["IF(CRM_MONEY>0,1,2)","IF(CRM_MONEY=0,1,2)","IF(CRM_MONEY<0,1,2)",
        "IFERROR(CRM_MONEY+1,42)","IF(FINANCE_ADVANCE_MONEY=0,1,2)","WORK_HOUR_DAY+1"];
      const result=calculate(formulas,values);
      expect(result.month).toMatchObject({QA_0:2,QA_1:2,QA_2:1,QA_3:42,QA_4:linked?1:2,QA_5:1});
      expect(result.issues).toEqual([]);
      expect(calculate(["CRM_MONEY+1"],values).issues.length).toBeGreaterThan(0);
    }
  });
  it("rejects ambiguous inputs, out-of-range values and corrupted ciphertext",async()=>{
    const {field,read,findMany}=source([{MONTH:"2027-01"},{MONTH:"2027-01"}]);
    await expect(read()).rejects.toThrow("Trùng dữ liệu");
    findMany.mockResolvedValue([field,field]);
    await expect(read()).rejects.toThrow("nhiều bảng");
    field.values[0].employeeId="other";
    findMany.mockResolvedValue([field]);
    await expect(read()).rejects.toThrow();
    const bad=await source([{MONTH:"2027-01",WORK_HOUR_DAY:"25"}]).read();
    expect(()=>bad("b",true)).toThrow("WORK_HOUR_DAY");
  });
  it("only reads requested sources, and preserves existing local aliases",async()=>{
    const {read,findMany}=source([]);
    await read(new Set(["JOB_TAX"]));
    expect(findMany).not.toHaveBeenCalled();
    const visibility={personal:false,company:true,description:""};
    const rows=compileTemplateFormulas([...keys].map((k,i)=>({...visibility,key:"QA_"+i,label:"QA",expression:"="+k,scope:"MONTH",kind:"column",result:"number"})));
    expect(profileReferences(rows)).toEqual(keys);
    expect(requiresProtectedReport(rows)).toBe(true);
    const local=compileTemplateFormulas([{...visibility,scope:"MONTH",key:"CRM_MONEY",label:"legacy",kind:"column",result:"number",expression:"=12"},
      {...visibility,scope:"MONTH",key:"OLD",label:"legacy",kind:"column",result:"number",expression:"=CRM_MONEY+1"}]);
    expect(requiresProtectedReport(local)).toBe(false);
    expect(evaluateTemplateFormulas(local,[],[]).month.OLD).toBe(13);
  });
});
