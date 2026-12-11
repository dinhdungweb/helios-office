import {ConfigService} from "@nestjs/config";
import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {usesEmployeeFieldFilters} from "./employee-field-filters";
import {EMPLOYEE_FILTER_CRITERIA_KEY,readEmployeeFilterCriteria,sealEmployeeFilterCriteria,redactEmployeeFilterCriteria} from "./employee-filter-criteria";
import {loadTemplateSubjects} from "../attendance/attendance-template-filter-facts";

const groups=[{conditions:[{field:"customField",operator:"eq",ids:["builtin:nationalId","PRIVATE_QA_IDENTIFIER"]}]}];
const cipher=()=>new PiiCipherService(new ConfigService({PII_ENCRYPTION_KEY:"private criteria test key",PII_INDEX_KEY:"test index"}));
it("keeps audit redaction idempotent without dropping the registered field reference",()=>{
 const first=redactEmployeeFilterCriteria({criteriaGroups:groups});
 expect(redactEmployeeFilterCriteria(first)).toEqual(first);
});
it("seals private conditions while retaining legacy public criteria and exact authorised reopening",()=>{
 const pii=cipher(),sealed=sealEmployeeFilterCriteria(groups,pii);
 expect(Array.isArray(sealed)).toBe(false);expect(JSON.stringify(sealed)).not.toContain("PRIVATE_QA_IDENTIFIER");
 expect(usesEmployeeFieldFilters(sealed)).toBe(true);expect(readEmployeeFilterCriteria(sealed,pii)).toEqual(groups);
 const publicGroups=[{conditions:[{field:"department",operator:"in",ids:["d"]}]}];
 expect(sealEmployeeFilterCriteria(publicGroups,pii)).toBe(publicGroups);
 expect(readEmployeeFilterCriteria(groups,pii)).toBe(groups);
});
it("rejects altered envelopes, wrong encryption context and unsupported stored structures",()=>{
 const pii=cipher();
 for(const value of [{sealed:"private plaintext"},{sealed:pii.encrypt(JSON.stringify(groups),{table:"Other",column:"criteriaGroups"})},{sealed:pii.encrypt('{}',EMPLOYEE_FILTER_CRITERIA_KEY)},{sealed:"x",extra:1},{conditions:[]}])expect(()=>readEmployeeFilterCriteria(value,pii)).toThrow();
});
it("keeps only condition fields and operators in audits, without copying entered identifiers",()=>{
 const pii=cipher(),redacted=redactEmployeeFilterCriteria({name:"QA",criteriaGroups:groups});
 expect(JSON.stringify(redacted)).not.toContain("PRIVATE_QA_IDENTIFIER");
 expect(redacted).toMatchObject({name:"QA",criteriaGroups:[{conditions:[{field:"customField",operator:"eq",ref:"builtin:nationalId"}]}]});
 const protectedAudit=redactEmployeeFilterCriteria({criteriaGroups:sealEmployeeFilterCriteria(groups,pii)});
 expect(protectedAudit).toEqual({criteriaGroups:{protected:true}});
});
it("decrypts membership before validation, restricts facts to the personal candidate and fails without a provider",async()=>{
 const pii=cipher(),raw=sealEmployeeFilterCriteria(groups,pii),condition=groups[0].conditions[0];
 const fields={readCriteria:jest.fn(value=>readEmployeeFilterCriteria(value,pii)),filterMatches:jest.fn().mockResolvedValue(new Map([[JSON.stringify(condition),["self"]]]))};
 const subject={subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],criteriaGroups:raw};
 expect(await loadTemplateSubjects({} as never,subject,"2026-12-01","2026-12-31",["self"],fields as never)).toEqual({OR:[{AND:[{id:{in:["self"]}}]}]});
 expect(fields.filterMatches).toHaveBeenCalledWith(groups[0].conditions,["self"],expect.any(String));
 await expect(loadTemplateSubjects({} as never,subject,"2026-12-01","2026-12-31",["self"])).rejects.toThrow("giải mã");
});
