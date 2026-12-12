import {ConfigService} from "@nestjs/config";
import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {EmployeeFieldsService,employeeCustomValueKey} from "./employee-fields.service";
import {normalizeEmployeeField} from "./employee-field-values";

const id="11111111-1111-4111-8111-111111111111",actor={account:{id:"admin",adminRole:"system_admin"}};
const condition={field:"customField",operator:"gt",ids:[id,"9007199254740993.49"]} as const;
function setup(){
 const pii=new PiiCipherService(new ConfigService({PII_ENCRYPTION_KEY:"custom fields test key",PII_INDEX_KEY:"custom fields test index"}));
 const definition=normalizeEmployeeField({name:"Private label",type:"money",defaultValue:"7"});
 const row={id,name:definition.name,type:definition.type,active:true,version:1,sortOrder:0,definition:pii.encrypt(JSON.stringify(definition),{table:"EmployeeField",column:"definition"}),createdAt:new Date(),updatedAt:new Date(),createdById:"admin",updatedById:"admin"};
 const prisma={employeeField:{findMany:jest.fn().mockResolvedValue([row]),findUnique:jest.fn().mockResolvedValue(row)},employee:{findMany:jest.fn().mockResolvedValue([{id:"self"}])},employeeCustomFieldValue:{findMany:jest.fn().mockResolvedValue([{employeeId:"self",fieldId:id,value:pii.encrypt(JSON.stringify("9007199254740993.5"),employeeCustomValueKey("self",id))}]),count:jest.fn().mockResolvedValue(0)},attendanceTemplate:{findMany:jest.fn().mockResolvedValue([])},$queryRaw:jest.fn().mockResolvedValue([]),$transaction:jest.fn()};
 prisma.$transaction.mockImplementation(callback=>callback(prisma));
 Object.assign(prisma,{employeeEmploymentReason:{findMany:jest.fn().mockResolvedValue([])},employeeLabel:{findMany:jest.fn().mockResolvedValue([])},employeeCertificateType:{findMany:jest.fn().mockResolvedValue([])},employeeIdentityDocument:{findMany:jest.fn().mockResolvedValue([])},employeeBankAccount:{findMany:jest.fn().mockResolvedValue([])},employeeQualification:{findMany:jest.fn().mockResolvedValue([])},employeeDocument:{groupBy:jest.fn().mockResolvedValue([])}});
 const scopes={grantsFor:jest.fn().mockResolvedValue([])};
 const service=new EmployeeFieldsService(prisma as never,scopes as never,{} as never,pii,{} as never);
 return {prisma,pii,scopes,service,row,definition};
}
it("matches exact encrypted values only for supplied candidate IDs and requested fields",async()=>{
 const {service,prisma}=setup(),input={...condition,ids:[...condition.ids]};
 const matches=await service.filterMatches([input], ["self"],"2026-12-11");
 expect(matches.get(JSON.stringify(input))).toEqual(["self"]);
 expect(prisma.employeeCustomFieldValue.findMany).toHaveBeenCalledWith({where:{fieldId:{in:[id]},employeeId:{in:["self"]}}});
 expect(prisma.employee.findMany).toHaveBeenCalledWith({where:{id:{in:["self"]}},select:{id:true}});
});

it("requires an actual sensitive-write grant covering the new department, never a self fallback",async()=>{
 const {service,scopes,prisma}=setup(),user={account:{id:"hr",adminRole:"user"}} as never;
 const values=[{fieldId:id,fieldVersion:1,version:0,value:"12.5"}];
 const scoped=Object.assign(scopes,{resolve:jest.fn().mockResolvedValue({level:"company"})});
 await expect(service.prepareCreation(user,"d",{values})).rejects.toThrow("phòng ban tạo mới");
 expect(prisma.employeeField.findMany).not.toHaveBeenCalled();
 scopes.grantsFor.mockResolvedValue([{scope:"department"}] as never);scoped.resolve.mockResolvedValue({level:"department",departmentIds:["d"],employeeIds:[]});
 await expect(service.prepareCreation(user,"outside",{values})).rejects.toThrow("phòng ban tạo mới");
 expect((await service.prepareCreation(user,"d",{values}))[0].value).toBe("12.5");
 scoped.resolve.mockResolvedValue({level:"self",departmentIds:[],employeeIds:["self"]});
 await expect(service.prepareCreation(user,"d",{values})).rejects.toThrow("phòng ban tạo mới");
});

it("rejects missing, repeated, stale or previously saved values before creating a profile",async()=>{
 const {service}=setup(),value={fieldId:id,fieldVersion:1,version:0,value:"12.5"};
 await expect(service.prepareCreation(actor as never,"d",{values:[]})).rejects.toThrow("Danh sách trường đã thay đổi");
 await expect(service.prepareCreation(actor as never,"d",{values:[value,value]})).rejects.toThrow("bị lặp");
 for(const change of [{fieldVersion:2},{version:1}])await expect(service.prepareCreation(actor as never,"d",{values:[{...value,...change}]})).rejects.toThrow("Cấu hình trường đã thay đổi");
 await expect(service.prepareCreation(actor as never,"d",{values:[{...value,value:"not-money"}]})).rejects.toThrow();
});

it("locks and revalidates creation metadata, encrypts values and audits only field IDs inside the caller transaction",async()=>{
 const {prisma,pii,scopes}=setup(),create=jest.fn(),audit=jest.fn();
 const service=new EmployeeFieldsService(prisma as never,scopes as never,{} as never,pii,{contextFields:()=>({})} as never);
 Object.assign(prisma.employeeCustomFieldValue,{create});Object.assign(prisma,{auditLog:{create:audit}});
 const dto={values:[{fieldId:id,fieldVersion:1,version:0,value:"9007199254740993.25"}]};
 await service.createValues(prisma as never,actor as never,"new-employee","d",dto);
 expect(prisma.$transaction).not.toHaveBeenCalled();expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
 expect(prisma.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(prisma.employeeField.findMany.mock.invocationCallOrder[0]);
 const data=create.mock.calls[0][0].data;expect(data.employeeId).toBe("new-employee");expect(data.value).not.toContain("9007199254740993.25");
 expect(JSON.parse(pii.decrypt(data.value,employeeCustomValueKey("new-employee",id)))).toBe("9007199254740993.25");
 expect(audit.mock.calls[0][0].data).toMatchObject({action:"employee_custom_fields.create",entityId:"new-employee",afterValue:{fieldIds:[id]}});
 expect(JSON.stringify(audit.mock.calls)).not.toContain("9007199254740993.25");
});
it("validates registered types and rejects corrupted ciphertext rather than treating it as empty",async()=>{
 const {service,prisma}=setup();
 await expect(service.filterMatches([{field:"customField",operator:"contains",ids:[id,"123"]}],undefined,"2026-12-11")).rejects.toThrow("không còn hợp lệ");
 expect(prisma.employeeCustomFieldValue.findMany).not.toHaveBeenCalled();
 prisma.employeeCustomFieldValue.findMany.mockResolvedValue([{employeeId:"self",fieldId:id,value:"pii:v1:corrupt"}]);
 await expect(service.filterMatches([{...condition,ids:[...condition.ids]}],["self"],"2026-12-11")).rejects.toThrow();
});

it("writes imported values with their expected versions and encrypted employee-bound keys in the caller transaction",async()=>{
 const {prisma,pii,scopes}=setup(),updateMany=jest.fn().mockResolvedValue({count:1}),audit=jest.fn(),access=jest.fn().mockResolvedValue({canManageSensitive:true});
 Object.assign(prisma.employeeCustomFieldValue,{updateMany});Object.assign(prisma,{auditLog:{create:audit}});
 const service=new EmployeeFieldsService(prisma as never,scopes as never,{access} as never,pii,{contextFields:()=>({})} as never);
 await service.applyImportedValues(prisma as never,actor as never,"self","d",{values:[{fieldId:id,fieldVersion:1,version:4,value:"9007199254740993.25"}]},false);
 expect(prisma.$transaction).not.toHaveBeenCalled();
 const call=updateMany.mock.calls[0][0];expect(call.where).toEqual({employeeId:"self",fieldId:id,version:4});
 expect(JSON.parse(pii.decrypt(call.data.value,employeeCustomValueKey("self",id)))).toBe("9007199254740993.25");
 expect(JSON.stringify(audit.mock.calls)).not.toContain("9007199254740993.25");
 updateMany.mockResolvedValue({count:0});
 await expect(service.applyImportedValues(prisma as never,actor as never,"self","d",{values:[{fieldId:id,fieldVersion:1,version:4,value:"13"}]},false)).rejects.toThrow("người khác sửa");
 expect(audit).toHaveBeenCalledTimes(1);
});

it("rechecks sensitive management of the existing employee before an imported overwrite",async()=>{
 const {prisma,pii,scopes}=setup();
 const service=new EmployeeFieldsService(prisma as never,scopes as never,{access:async()=>({canManageSensitive:false})} as never,pii,{} as never);
 await expect(service.applyImportedValues(prisma as never,actor as never,"self","d",{values:[]},false)).rejects.toThrow("hồ sơ nhạy cảm");
 expect(prisma.employeeField.findMany).not.toHaveBeenCalled();
});
it("does not expose encrypted defaults in filter metadata and refuses unauthorized metadata reads",async()=>{
 const {service,prisma}=setup();
 await expect(service.filterMetadata({account:{id:"reader",adminRole:"user"}} as never)).rejects.toThrow("hồ sơ nhạy cảm");
 expect(prisma.employeeField.findMany).not.toHaveBeenCalled();
 const metadata=await service.filterMetadata(actor as never);
 const custom=metadata.find(field=>field.ref===id);
 expect(custom).toMatchObject({ref:id,label:"Private label",kind:"number"});
 expect(custom).not.toHaveProperty("defaultValue");expect(custom).not.toHaveProperty("root");
});
it("protects definitions already referenced by templates even before any profile value exists",async()=>{
 const {service,prisma}=setup();
 prisma.attendanceTemplate.findMany.mockResolvedValue([{criteriaGroups:[{conditions:[{field:"currentDate",operator:"gte",ids:["custom:"+id,"-","1"]}]}]}]);
 await expect(service.update(actor as never,id,{definition:{name:"Renamed",type:"char"},active:true,version:1})).rejects.toThrow("được dùng trong mẫu bảng công");
});
it("revalidates the registered type after acquiring template-save locks",async()=>{
 const {service,prisma,pii,row}=setup();
 prisma.employeeField.findMany.mockResolvedValue([{...row,type:"char",definition:pii.encrypt(JSON.stringify(normalizeEmployeeField({name:"Changed type",type:"char"})),{table:"EmployeeField",column:"definition"})}]);
 await expect(service.lockFilters(prisma as never,[{...condition,ids:[...condition.ids]}])).rejects.toThrow("không còn hợp lệ");
 expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
});

it("keeps retired label identities readable without allowing new templates to select them",async()=>{
 const {service,prisma}=setup(),labelId="22222222-2222-4222-8222-222222222222";
 Object.assign(prisma,{employeeLabel:{findMany:jest.fn(async (query:{where?:{deletedAt?:null}})=>query.where?.deletedAt===null?[]:[{id:labelId,name:"Deleted QA"}])}});
 Object.assign(prisma,{employeeLabelAssignment:{findMany:jest.fn().mockResolvedValue([])}});
 const condition={field:"customField",operator:"in",ids:["builtin:labels",labelId]} as never;
 await expect(service.validateFilters([condition])).rejects.toThrow("không còn hợp lệ");
 const matched=await service.filterMatches([condition],["self"],"2026-12-12");expect(matched.get(JSON.stringify(condition))).toEqual([]);
 const excluded={...condition as object,field:"customField",operator:"notIn",ids:["builtin:labels",labelId]} as never;
 expect((await service.filterMatches([excluded],["self"],"2026-12-12")).get(JSON.stringify(excluded))).toEqual(["self"]);
});
