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
it("validates registered types and rejects corrupted ciphertext rather than treating it as empty",async()=>{
 const {service,prisma}=setup();
 await expect(service.filterMatches([{field:"customField",operator:"contains",ids:[id,"123"]}],undefined,"2026-12-11")).rejects.toThrow("không còn hợp lệ");
 expect(prisma.employeeCustomFieldValue.findMany).not.toHaveBeenCalled();
 prisma.employeeCustomFieldValue.findMany.mockResolvedValue([{employeeId:"self",fieldId:id,value:"pii:v1:corrupt"}]);
 await expect(service.filterMatches([{...condition,ids:[...condition.ids]}],["self"],"2026-12-11")).rejects.toThrow();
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
