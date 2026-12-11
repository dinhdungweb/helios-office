import {ConfigService} from "@nestjs/config";
import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {RECORD_PII_FIELDS} from "../employee-records/employee-records.service";
import {loadEmployeeBuiltinValues,employeeBuiltinCatalogValues} from "./employee-builtin-filter-values";
import {employeeBuiltinFilterDefinitions,employeeBuiltinFilterKey,employeeBuiltinOptionValue} from "./employee-builtin-filters";
import {employeeFieldFilterSpecs,validEmployeeFieldFilter} from "./employee-field-filters";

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
