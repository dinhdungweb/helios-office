import {salaryMonth} from "../attendance/attendance-template-finance";
import {componentCode} from "../salary-profiles/salary-profiles.service";
import {ConfigService} from "@nestjs/config";
import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {RECORD_PII_FIELDS} from "../employee-records/employee-records.service";
import {loadEmployeeBuiltinValues,employeeBuiltinCatalogValues} from "./employee-builtin-filter-values";
import {employeeBuiltinFilterDefinitions,employeeBuiltinFilterKey,employeeBuiltinOptionValue} from "./employee-builtin-filters";
import {employeeFieldFilterSpecs,validEmployeeFieldFilter,matchEmployeeFieldFilter} from "./employee-field-filters";

it("uses the Trial image presence choices and rejects other values rather than arbitrary catalog IDs",()=>{
 const fields=employeeBuiltinFilterDefinitions(),spec=employeeFieldFilterSpecs(fields).find(field=>field.ref==="builtin:nationalIdFrontImage")!;
 expect(spec.definition.options).toEqual([{value:"1",label:"Đã có",description:""},{value:"0",label:"Chưa có",description:""}]);
 expect(validEmployeeFieldFilter({field:"customField",operator:"in",ids:[spec.ref,"1"]},spec)).toBe(true);
 expect(validEmployeeFieldFilter({field:"customField",operator:"in",ids:[spec.ref,"unregistered"]},spec)).toBe(false);
});
it("checks both attached profile images and typed identity references, with a single presence value per employee",async()=>{
 const {prisma,pii,read}=fixture(),decrypt=jest.spyOn(pii,"decrypt");
 const imageDocuments=Object.assign(prisma.employeeDocument,{findMany:jest.fn().mockResolvedValue([{employeeId:"self",fieldName:"identityFrontImage"}])});
 prisma.employeeIdentityDocument.findMany.mockResolvedValue([{employeeId:"self",kind:"national_id",frontFileId:null,backFileId:"existing-file"}]);
 const values=await read(["nationalIdFrontImage","nationalIdBackImage"],["self","empty"]);
 expect(values.get("self")).toEqual({nationalIdFrontImage:["1"],nationalIdBackImage:["1"]});
 expect(values.get("empty")).toEqual({nationalIdFrontImage:["0"],nationalIdBackImage:["0"]});
 expect(imageDocuments.findMany).toHaveBeenCalledWith({where:{employeeId:{in:["self","empty"]},fieldName:{in:["identityFrontImage","identityBackImage"]}},select:{employeeId:true,fieldName:true}});
 expect(prisma.employeeIdentityDocument.findMany.mock.calls[0][0]).toMatchObject({select:{number:false,frontFileId:true,backFileId:true}});
 expect(decrypt).not.toHaveBeenCalled();
});

function fixture(){
 const pii=new PiiCipherService(new ConfigService({PII_ENCRYPTION_KEY:"builtin filter test key",PII_INDEX_KEY:"builtin filter test index"}));
 const prisma={employee:{findMany:jest.fn().mockResolvedValue([{id:"self"},{id:"empty"}])},employeeIdentityDocument:{findMany:jest.fn().mockResolvedValue([])},employeeBankAccount:{findMany:jest.fn().mockResolvedValue([])},employeeQualification:{findMany:jest.fn().mockResolvedValue([])},employeeDocument:{groupBy:jest.fn().mockResolvedValue([])}};
 const read=(keys:Parameters<typeof loadEmployeeBuiltinValues>[2],ids?:string[])=>loadEmployeeBuiltinValues(prisma as never,pii,keys,ids);
 return {prisma,pii,read};
}
it("restricts the builtin namespace and keeps catalog keys stable without accepting arbitrary HR properties",()=>{
 expect(employeeBuiltinFilterKey("builtin:taxCode")).toBe("taxCode");
 expect(employeeBuiltinFilterKey("builtin:salary")).toBeNull();
 expect(employeeBuiltinFilterKey("builtin:__proto__")).toBeNull();
 const label="Ngân hàng "+"x".repeat(250),value=employeeBuiltinOptionValue("bankName",label);
 expect(value).toHaveLength(66);expect(value).toBe(employeeBuiltinOptionValue("bankName",label));
 expect(value).not.toBe(employeeBuiltinOptionValue("passportType",label));
 const definitions=employeeBuiltinFilterDefinitions({bankName:[label]});
 expect(definitions.find(field=>field.id==="builtin:bankName")?.options).toEqual([{value,label,description:""}]);
 expect(definitions.find(field=>field.id==="builtin:taxCode")?.options).toEqual([]);
});
it("loads only candidate IDs and never selects or decrypts identifiers while building catalog choices",async()=>{
 const {prisma,pii,read}=fixture(),decrypt=jest.spyOn(pii,"decrypt");
 prisma.employeeIdentityDocument.findMany.mockResolvedValue([{employeeId:"self",kind:"national_id",issuedPlace:"Hà Nội"}]);
 prisma.employeeBankAccount.findMany.mockResolvedValue([{employeeId:"self",bankName:"QA Bank"}]);
 const values=await read(["nationalIdIssuedPlace","bankName"],["self"]);
 expect(prisma.employee.findMany).toHaveBeenCalledWith({where:{id:{in:["self"]}},select:{id:true,taxCode:false,userAccountId:false}});
 expect(prisma.employeeIdentityDocument.findMany.mock.calls[0][0]).toMatchObject({where:{employeeId:{in:["self","empty"]},kind:{in:["national_id"]}},select:{number:false,issuedPlace:true}});
 expect(prisma.employeeBankAccount.findMany.mock.calls[0][0]).toMatchObject({select:{accountNumber:false,bankName:true}});
 expect(decrypt).not.toHaveBeenCalled();
 expect(employeeBuiltinCatalogValues(values,["nationalIdIssuedPlace","bankName","taxCode"])).toEqual({nationalIdIssuedPlace:["Hà Nội"],bankName:["QA Bank"]});
});
it("uses the established encryption contexts and keeps all identity documents, but only the primary bank account",async()=>{
 const {prisma,pii,read}=fixture(),seal=(value:string,key:typeof RECORD_PII_FIELDS.document)=>pii.encrypt(value,key);
 prisma.employee.findMany.mockResolvedValue([{id:"self",taxCode:seal("QATAX261212",RECORD_PII_FIELDS.taxCode),userAccountId:"linked"}]);
 prisma.employeeIdentityDocument.findMany.mockResolvedValue([{employeeId:"self",kind:"national_id",number:seal("QAID1",RECORD_PII_FIELDS.document)},{employeeId:"self",kind:"national_id",number:seal("QAID2",RECORD_PII_FIELDS.document)}]);
 prisma.employeeBankAccount.findMany.mockResolvedValue([{employeeId:"self",accountNumber:seal("123456",RECORD_PII_FIELDS.bank),accountName:"QA PRIMARY",bankName:"QA Bank"},{employeeId:"self",accountNumber:"invalid secondary ciphertext",accountName:"Secondary",bankName:"Other"}]);
 const values=await read(["nationalId","taxCode","bankNumber","bankAccountName","linkedAccount"],["self"]);
 expect(values.get("self")).toEqual({nationalId:["QAID1","QAID2"],taxCode:["QATAX261212"],bankNumber:["123456"],bankAccountName:["QA PRIMARY"],linkedAccount:["linked"]});
 expect(prisma.employeeBankAccount.findMany.mock.calls[0][0]).toMatchObject({orderBy:[{isPrimary:"desc"},{createdAt:"asc"},{id:"asc"}]});
});
it("reads typed education and counts real attached documents, retaining zero for employees without files",async()=>{
 const {prisma,read}=fixture();
 prisma.employeeQualification.findMany.mockResolvedValue([{employeeId:"self",institution:"QA University"},{employeeId:"self",institution:"QA University"}]);
 prisma.employeeDocument.groupBy.mockResolvedValue([{employeeId:"self",_count:{_all:2}}]);
 const values=await read(["educationInstitution","attachmentCount"],["self","empty"]);
 expect(values.get("self")).toEqual({educationInstitution:["QA University"],attachmentCount:["2"]});
 expect(values.get("empty")).toEqual({attachmentCount:["0"]});
 expect(prisma.employeeQualification.findMany.mock.calls[0][0]).toMatchObject({where:{kind:"education",employeeId:{in:["self","empty"]}}});
});
it("does not query any subordinate records for an empty candidate set",async()=>{
 const {prisma,read}=fixture();prisma.employee.findMany.mockResolvedValue([]);
 expect(await read(["nationalId","bankNumber","attachmentCount"],[])).toEqual(new Map());
 expect(prisma.employeeIdentityDocument.findMany).not.toHaveBeenCalled();expect(prisma.employeeBankAccount.findMany).not.toHaveBeenCalled();expect(prisma.employeeDocument.groupBy).not.toHaveBeenCalled();
});
it("fails closed on corrupted requested ciphertext instead of reporting an empty field",async()=>{
 const {prisma,read}=fixture();prisma.employee.findMany.mockResolvedValue([{id:"self",taxCode:"pii:v1:corrupt"}]);
 await expect(read(["taxCode"],["self"])).rejects.toThrow();
});

it("distinguishes absent, inactive and active signature records regardless of the contract flag",async()=>{
 const {read,prisma}=fixture();
 prisma.employee.findMany.mockResolvedValue([
  {id:"missing",isDigitalContract:true,signatureState:null},
  {id:"pending",signatureState:"created",signatureIssuedOn:null,legalEntity:" QA Legal "},
  {id:"issued",signatureState:"active",signatureIssuedOn:new Date("2026-12-13"),isDigitalContract:false}
 ]);
 const facts=await read(["signatureCreated","signatureActive","signatureIssuedOn","legalEntity"]);
 expect(facts.get("missing")).toEqual({signatureCreated:["0"],signatureActive:["0"]});
 expect(facts.get("pending")).toEqual({signatureCreated:["1"],signatureActive:["0"],legalEntity:["QA Legal"]});
 expect(facts.get("issued")).toEqual({signatureCreated:["1"],signatureActive:["1"],signatureIssuedOn:["2026-12-13"]});
 const specs=employeeFieldFilterSpecs(employeeBuiltinFilterDefinitions());
 for(const ref of ["builtin:signatureCreated","builtin:signatureActive"]){
  const spec=specs.find(item=>item.ref===ref);
  expect(spec?.definition.options.map(o=>o.value)).toEqual(["0","1"]);
  expect(validEmployeeFieldFilter({field:"customField",operator:"in",ids:[ref,"2"]},spec)).toBe(false);
 }
});

it("queries only the position salary component from the current period and distinguishes zero from no salary",async()=>{
 const {prisma,pii,read}=fixture();
 const encrypt=(v:string,code="POSITION_SALARY")=>({component:{code},amount:pii.encrypt(v,{table:"SalaryProfileLine",column:"amount"})});
 const findMany=jest.fn().mockResolvedValue([
  {employeeId:"self",effectiveFrom:new Date("2026-12-01"),lines:[encrypt("125000"),encrypt("25000")]},
  {employeeId:"self",effectiveFrom:new Date("2026-11-01"),lines:[encrypt("100000")]},
  {employeeId:"zero",effectiveFrom:new Date("2026-11-01"),lines:[encrypt("0"),encrypt("1512003","salary_real")]},
  {employeeId:"empty",effectiveFrom:new Date("2026-11-01"),lines:[]}
 ]);
 prisma.employee.findMany.mockResolvedValue([{id:"self"},{id:"zero"},{id:"empty"}]);
 const origins=jest.fn().mockResolvedValue([]);
 Object.assign(prisma,{salaryProfile:{findMany},$queryRaw:origins});
 const facts=await read(["positionSalary"]);
 expect(facts.get("self")).toEqual({positionSalary:["150000"]});
 expect(facts.get("zero")).toEqual({positionSalary:["0"]});
 expect(facts.get("empty")).toEqual({});
 expect(origins.mock.calls[0][0].values).toEqual(["empty"]);
 expect(origins.mock.calls[0][0].sql).toContain("employee_bank.replace");
 expect(origins.mock.calls[0][0].sql).toContain("IS DISTINCT FROM 'import'");
 origins.mockResolvedValue([{entityId:"empty"}]);
 expect((await read(["positionSalary"])).get("empty")).toEqual({positionSalary:[""]});
 expect(findMany.mock.calls[0][0].select.lines).toEqual({where:{component:{kind:"salary",code:{in:["basic","cb","salary_type_cb","POSITION_SALARY","SALARY_REAL","LUONG_VI_TRI"],mode:"insensitive"}}},select:{amount:true,component:{select:{code:true}}}});
});

it("matches the Trial 575 boundary matrix without assigning a negative salary",()=>{
 const spec=employeeFieldFilterSpecs(employeeBuiltinFilterDefinitions()).find(f=>f.ref==="builtin:positionSalary")!;
 const matches=(operator:string,ids:string[],values:string[]=[])=>matchEmployeeFieldFilter(
   {field:"customField",operator,ids:[spec.ref,...ids]},spec,values,"2026-12-14");
 for(const op of ["lt","lte","neq"])expect(matches(op,["0"])).toBe(true);
 for(const op of ["eq","gt","gte"])expect(matches(op,["0"])).toBe(false);
 expect(matches("empty",[])).toBe(false);
 expect(matches("empty",[],[""])).toBe(true);
 for(const op of ["lt","lte","eq","neq","gt","gte"])expect(matches(op,["0"],[""])).toBe(false);
 expect(matches("lt",["-1"])).toBe(false);
 expect(matches("gt",["-0.000001"])).toBe(true);
 expect(matches("between",["-1","0"])).toBe(true);
 expect(matches("between",["-1","1"])).toBe(true);
 expect(matches("between",["0","0"])).toBe(false);
 expect(matches("between",["0","999999999"])).toBe(false);
 expect(matches("between",["-2","-1"])).toBe(false);
 expect(matches("eq",["0"],["0"])).toBe(true);
 expect(matches("lt",["0"],["0"])).toBe(false);
 expect(matches("gt",["0"],["120"])).toBe(true);
 expect(matches("lt",["1".repeat(50)])).toBe(false);
});

it("imports the numeric salary_real alias, preserving the canonical zero and the 8 Trial comparisons",async()=>{
 const {prisma,pii,read}=fixture();
 const line=(code:string,value:string)=>({component:{code},amount:pii.encrypt(value,{table:"SalaryProfileLine",column:"amount"})});
 const row={employeeId:"self",effectiveFrom:new Date("2026-12-15"),lines:[line("salary_real","1820163")]};
 prisma.employee.findMany.mockResolvedValue([{id:"self"}]);
 const findMany=jest.fn().mockResolvedValue([row]);
 Object.assign(prisma,{salaryProfile:{findMany}});
 const values=(await read(["positionSalary"])).get("self")!.positionSalary!;
 expect(values).toEqual(["1820163"]);
 const spec=employeeFieldFilterSpecs(employeeBuiltinFilterDefinitions()).find(f=>f.ref==="builtin:positionSalary")!;
 for(const [operator,ids,expected] of [
   ["eq",["1820163"],true],["neq",["1820163"],false],["gt",["1820163"],false],["gte",["1820163"],true],
   ["lt",["1820164"],true],["lte",["1820162"],false],["between",["1820000","1820163"],true],["empty",[],false]
 ] as const)expect(matchEmployeeFieldFilter({field:"customField",operator,ids:[spec.ref,...ids]},spec,values,"2026-12-15")).toBe(expected);
 row.lines.push(line("POSITION_SALARY","0"));
 expect((await read(["positionSalary"])).get("self")?.positionSalary).toEqual(["0"]);
});

it("replays the Trial AT-26 roster across all eight salary operators, including the untouched import",async()=>{
  const {prisma,read}=fixture();
  const manual=["AUTHOR_1212","PROBATION_1212","STATUS_1212","ECONTRACT_1212","IMPORT_1212_B",
    "1312_META","NB_1312B","BANK_1412","FIXED_1512"];
  const imported="IMPORT_1212_A";
  const ids=[...manual,imported];
  prisma.employee.findMany.mockResolvedValue(ids.map(id=>({id})));
  Object.assign(prisma,{
    salaryProfile:{findMany:async()=>[{employeeId:"FIXED_1512",effectiveFrom:new Date("2026-12-15"),lines:[]}]},
    $queryRaw:async()=>[{entityId:imported}]
  });
  const facts=await read(["positionSalary"],ids);
  const spec=employeeFieldFilterSpecs(employeeBuiltinFilterDefinitions()).find(f=>f.ref==="builtin:positionSalary")!;
  for(const [operator,values,expected] of [
    ["empty",[],[imported]],["lt",["0"],manual],["lte",["0"],manual],["lte",["1820163"],manual],
    ["gt",["0"],[]],["gte",["0"],[]],["gt",["-1"],manual],["neq",["0"],manual],
    ["neq",["1820163"],manual],["eq",["0"],[]],["eq",["1820163"],[]],
    ["between",["-1","0"],manual],["between",["0","1820164"],[]]
  ] as const){
    const actual=ids.filter(id=>matchEmployeeFieldFilter({field:"customField",operator,ids:[spec.ref,...values]},
      spec,facts.get(id)?.positionSalary??[],"2026-12-15"));
    expect(actual).toEqual(expected);
  }
});

// Trial 13161 and 580 show positive gross, but their roster does not find
// that amount. Helios deliberately matches the displayed SALARY_REAL.
it.each([
  ["cb",1820164,0],["basic",4151223,0],["SALARY_TYPE_CB",0,0],["CB",1800000,20164]
] as const)("filters by the displayed salary using %s = %i plus %i, even over a different explicit line",async(code,value,additional)=>{
  const {prisma,pii,read}=fixture();
  const line=(code:string,amount:number,kind="salary")=>({component:{id:code,code,kind},amount:pii.encryptAmount(amount,{table:"SalaryProfileLine",column:"amount"})});
  const lines=[line(code,value),line("position_salary",1316100),line("salary_real",1316101),
    line("luong_vi_tri",1316102),line("P1",3151219),line("net",801234),line("meal",55000,"allowance")];
  if(additional)lines.push(line("basic",additional));
  const row={employeeId:"self",effectiveFrom:new Date("2026-12-15"),effectiveTo:null,lines};
  const amount=salaryMonth([row],"2026-12-15",pii).SALARY_REAL;
  expect(amount).toBe(value+additional);
  const findMany=jest.fn().mockImplementation(({select})=>{
    const {kind,code}=select.lines.where.component;
    return [{...row,lines:lines.filter(l=>l.component.kind===kind&&code.in.some((c:string)=>c.toLowerCase()===l.component.code.toLowerCase()))}];
  });
  prisma.employee.findMany.mockResolvedValue([{id:"self"}]);
  Object.assign(prisma,{salaryProfile:{findMany}});
  const values=(await read(["positionSalary"])).get("self")!.positionSalary!;
  expect(values).toEqual([String(amount)]);
  const spec=employeeFieldFilterSpecs(employeeBuiltinFilterDefinitions()).find(f=>f.ref==="builtin:positionSalary")!;
  const matches=(operator:string,...ids:string[])=>matchEmployeeFieldFilter(
    {field:"customField",operator,ids:[spec.ref,...ids]},spec,values,"2026-12-15");
  expect(matches("eq",String(amount))).toBe(true);
  expect(matches("gt","0")).toBe(Number(amount)>0);
  expect(matches("between",String(amount),String(amount))).toBe(true);
  for(const other of ["1316100","1316101","1316102","3151219","801234","55000"])expect(matches("eq",other)).toBe(false);
});

it("finds the catalog-created Lương vị trí and never sums it with an existing import",async()=>{
  const {prisma,pii,read}=fixture();
  const code=componentCode("Lương vị trí");
  const line=(code:string,amount:number)=>({component:{code},amount:pii.encryptAmount(amount,{table:"SalaryProfileLine",column:"amount"})});
  const rows=[
    [line(code,1820164)],
    [line(code,0)],
    [line(code,1820164),line("salary_real",1316100)],
    [line(code,1820164),line("salary_real",1316100),line("position_salary",0)]
  ].map((lines,i)=>({employeeId:String(i),effectiveFrom:new Date("2026-12-15"),lines}));
  prisma.employee.findMany.mockResolvedValue(rows.map(({employeeId:id})=>({id})));
  const findMany=jest.fn().mockResolvedValue(rows);
  Object.assign(prisma,{salaryProfile:{findMany}});
  const values=await read(["positionSalary"]);
  expect(findMany.mock.calls[0][0].select.lines.where.component.code.in).toContain(code.toUpperCase());
  expect(rows.map(r=>values.get(r.employeeId)?.positionSalary)).toEqual([["1820164"],["0"],["1316100"],["0"]]);
  const spec=employeeFieldFilterSpecs(employeeBuiltinFilterDefinitions()).find(f=>f.ref==="builtin:positionSalary")!;
  for(const [operator,args,expected] of [
    ["eq",["1820164"],[0]],["gt",["0"],[0,2]],["gte",["1820164"],[0]],
    ["lt",["0"],[]],["lte",["0"],[1,3]],["neq",["1820164"],[1,2,3]],
    ["between",["1820163","1820165"],[0]],["empty",[],[]]
  ] as const){
    const matched=rows.flatMap(({employeeId},i)=>matchEmployeeFieldFilter(
      {field:"customField",operator,ids:[spec.ref,...args]},spec,values.get(employeeId)?.positionSalary??[],"2026-12-15")?[i]:[]);
    expect(matched).toEqual(expected);
  }
});
