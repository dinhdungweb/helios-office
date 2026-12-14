import {compileTemplateFormulas,evaluateTemplateFormulas} from "./attendance-template-formulas";
import {loadProfileInputs,profileReferences} from "./attendance-template-profile";
import {monthlyTaxRelief,workplaceHeadcounts} from "./attendance-template-month-sources";
import {requiresProtectedReport} from "./attendance-template-protected";

const formula=(expression:string,key="TEST")=>({
  scope:"MONTH",key,label:key,expression,result:"number",kind:"column",personal:false,company:true,description:""
});
describe("AT-26/27 Trial 571",()=>{
  it("returns per-dependent relief by board month, including the 2026 boundary",()=>{
    const rows=compileTemplateFormulas([formula("DEDUCT_PRIVATE+2*MONTH!TAX_PERSON"),formula("TAX_PERSON","ONE")]);
    const calculate=(month:string)=>evaluateTemplateFormulas(rows,[],[],undefined,monthlyTaxRelief(month)).month;
    expect(calculate("2025-12")).toMatchObject({TEST:19800000,ONE:4400000});
    expect(calculate("2026-01")).toMatchObject({TEST:27900000,ONE:6200000});
    expect(calculate("2019-12").ONE).toBeNull();
  });
  it("preserves local keys and literal constants, protecting nested references",()=>{
    const rows=compileTemplateFormulas([formula("6","BANK_ACCOUNT"),formula("BANK_ACCOUNT*2"),formula("7","STATE_ID"),
      {...formula("JOB_TAX","VALUE1"),kind:"constant",result:"text"}]);
    expect(requiresProtectedReport(rows)).toBe(false);
    expect(evaluateTemplateFormulas(rows,[],[],undefined,{BANK_ACCOUNT:"masked",STATE_ID:"001"}).month.TEST).toBe(12);
    expect(requiresProtectedReport(compileTemplateFormulas([formula('IF(MONTH!JOB_TAX="",0,1)')]))).toBe(true);
  });
  it("uses only scoped bank and document suffixes, primary first, no raw personal numbers",async()=>{
    const employee={findMany:jest.fn().mockResolvedValue([{id:"a",taxCodeLast4:"0005",socialInsuranceLast4:"9012"},{id:"b",fullName:"  Đối   chiếu Đặng "}])};
    const employeeBankAccount={findMany:jest.fn().mockResolvedValue([
      {employeeId:"a",accountName:"QA",bankName:"QA Bank",bankBranch:"HN",accountNumberLast4:"98760009"},
      {employeeId:"a",accountName:"Other"}])};
    const employeeIdentityDocument={findMany:jest.fn().mockResolvedValue([{employeeId:"a",numberLast4:"0001"},{employeeId:"a",numberLast4:"0022"}])};
    const db={employee,employeeBankAccount,employeeIdentityDocument} as unknown as Parameters<typeof loadProfileInputs>[0];
    const expected={BANK_ACCOUNT_NAME:"QA",BANK_NAME:"QA Bank",BANK_BRANCH:"HN",PRIVATE_CODE:"•••• 0001",
      JOB_TAX:"•••• 0005",PREMIUM_NUMBER:"•••• 9012",BANK_ACCOUNT:"•••• 0009"};
    const rows=compileTemplateFormulas(Object.keys(expected).map(key=>formula("=MONTH!"+key,"QA_"+key)));
    const inputs=await loadProfileInputs(db,["a","b"],profileReferences(rows),"2026-12-01","2026-12-31");
    expect(inputs.get("a")).toEqual(expected);
    expect(inputs.get("b")).toMatchObject({BANK_ACCOUNT_NAME:"DOI CHIEU DANG",BANK_ACCOUNT:"",PRIVATE_CODE:""});
    const result=evaluateTemplateFormulas(rows,[],[],undefined,inputs.get("a")).month;
    for(const [key,value] of Object.entries(expected))expect(result["QA_"+key]).toBe(value);
    expect(employeeBankAccount.findMany.mock.calls[0][0].where).toEqual({employeeId:{in:["a","b"]}});
    expect(employeeBankAccount.findMany.mock.calls[0][0].select).not.toHaveProperty("accountNumber");
    expect(employeeIdentityDocument.findMany.mock.calls[0][0].select).not.toHaveProperty("number");
    expect(employee.findMany.mock.calls[0][0].select.profileData).toBe(false);
  });
  it("counts each colleague once and applies workplace changes only on their effective dates",()=>{
    const base={employeeId:"a",startDate:new Date("2026-01-01"),endDate:null,terminatedAt:null,workplaceId:"HQ",appendices:[]};
    const count=workplaceHeadcounts([{...base,appendices:[{effectiveFrom:new Date("2026-12-15"),effectiveTo:new Date("2026-12-20"),changes:{workplaceId:"B"}}]},
      {...base,startDate:new Date("2025-01-01")},{...base,employeeId:"b"},{...base,employeeId:"c",workplaceId:null}]);
    expect(count("a","2026-12-14")).toBe(2);
    expect(count("a","2026-12-15")).toBe(1);
    expect(count("b","2026-12-20")).toBe(1);
    expect(count("b","2026-12-21")).toBe(2);
    expect(count("c","2026-12-21")).toBe(0);
  });
});
