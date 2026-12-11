import {employeeBuiltinFilterDefinitions,employeeBuiltinOptionValue} from "./employee-builtin-filters";
import {loadEmployeeBuiltinValues} from "./employee-builtin-filter-values";
import {employeeFieldFilterSpecs,validEmployeeFieldFilter} from "./employee-field-filters";
it("keeps type IDs stable across label edits and rejects absent IDs against the real catalog",()=>{
 const id="11111111-1111-4111-8111-111111111111",make=(label:string)=>employeeBuiltinFilterDefinitions({},{certificateType:[{value:id,label}]});
 const before=make("Original"),after=make("Renamed");expect(before.find(f=>f.id==="builtin:certificateType")?.options[0].value).toBe(after.find(f=>f.id==="builtin:certificateType")?.options[0].value);
 expect(employeeBuiltinOptionValue("certificateType",id)).toBe(id);
 const spec=employeeFieldFilterSpecs(after).find(f=>f.ref==="builtin:certificateType");expect(validEmployeeFieldFilter({field:"customField",operator:"in",ids:["builtin:certificateType",id]},spec)).toBe(true);expect(validEmployeeFieldFilter({field:"customField",operator:"in",ids:["builtin:certificateType","Renamed"]},spec)).toBe(false);
});
it("uses typed classification inside the candidate scope without reading certificate names or numbers",async()=>{
 const prisma={employee:{findMany:jest.fn().mockResolvedValue([{id:"e"}])},employeeQualificationCertificateType:{findMany:jest.fn().mockResolvedValue([{typeId:"t",qualification:{employeeId:"e"}}])}},pii={decrypt:jest.fn()};
 expect((await loadEmployeeBuiltinValues(prisma as never,pii as never,["certificateType"],["e"])).get("e")).toEqual({certificateType:["t"]});expect(pii.decrypt).not.toHaveBeenCalled();expect(prisma.employeeQualificationCertificateType.findMany).toHaveBeenCalledWith({where:{qualification:{employeeId:{in:["e"]},kind:"certificate"}},select:{typeId:true,qualification:{select:{employeeId:true}}}});
});
