import {employeeBuiltinFilterDefinitions,employeeBuiltinOptionValue} from "./employee-builtin-filters";
import {employeeFieldFilterSpecs,matchEmployeeFieldFilter,validEmployeeFieldFilter} from "./employee-field-filters";
import {validTemplateFilter} from "../attendance/attendance-template-filters";
import {loadEmployeeBuiltinValues} from "./employee-builtin-filter-values";
const labels=[{value:"11111111-1111-4111-8111-111111111111",label:"A"},{value:"22222222-2222-4222-8222-222222222222",label:"B"}],spec=employeeFieldFilterSpecs(employeeBuiltinFilterDefinitions({},{labels})).find(s=>s.ref==="builtin:labels")!,condition=(operator:string,ids=labels.map(l=>l.value))=>({field:"customField",operator,ids:[spec.ref,...ids]});
it("uses catalog identities and requires all selected labels for the Trial và operator",()=>{
 expect(spec.definition.multiple).toBe(true);expect(employeeBuiltinOptionValue("labels",labels[0].value)).toBe(labels[0].value);
 expect(validEmployeeFieldFilter(condition("all"),spec)).toBe(true);
 expect(matchEmployeeFieldFilter(condition("all"),spec,[labels[0].value],"2026-12-12")).toBe(false);
 expect(matchEmployeeFieldFilter(condition("all"),spec,labels.map(l=>l.value),"2026-12-12")).toBe(true);
 expect(matchEmployeeFieldFilter(condition("in"),spec,[labels[0].value],"2026-12-12")).toBe(true);
 expect(matchEmployeeFieldFilter(condition("notIn"),spec,[],"2026-12-12")).toBe(true);
 expect(validEmployeeFieldFilter(condition("all",[]),spec)).toBe(false);
 expect(validEmployeeFieldFilter(condition("all",["forged-id"]),spec)).toBe(false);
 expect(validTemplateFilter({field:"department",operator:"all",ids:[labels[0].value]})).toBe(false);
});
it("keeps all unsupported types fail-closed and retains empty/notEmpty semantics",()=>{
 const single=employeeFieldFilterSpecs(employeeBuiltinFilterDefinitions())[0];
 expect(validEmployeeFieldFilter({field:"customField",operator:"all",ids:[single.ref,"x"]},single)).toBe(false);
 expect(matchEmployeeFieldFilter(condition("empty",[]),spec,[],"2026-12-12")).toBe(true);
 expect(matchEmployeeFieldFilter(condition("notEmpty",[]),spec,[labels[0].value],"2026-12-12")).toBe(true);
});
it("reads label IDs only for the bounded candidates and only when requested",async()=>{
 const prisma={employee:{findMany:jest.fn().mockResolvedValue([{id:"self"}])},employeeLabelAssignment:{findMany:jest.fn().mockResolvedValue([{employeeId:"self",labelId:labels[0].value},{employeeId:"other",labelId:labels[1].value}])}};
 const values=await loadEmployeeBuiltinValues(prisma as never,{} as never,["labels"],["self"]);
 expect(prisma.employeeLabelAssignment.findMany).toHaveBeenCalledWith({where:{employeeId:{in:["self"]}},select:{employeeId:true,labelId:true}});expect(values.get("self")).toEqual({labels:[labels[0].value]});expect(values.has("other")).toBe(false);
 prisma.employeeLabelAssignment.findMany.mockClear();await loadEmployeeBuiltinValues(prisma as never,{} as never,[],["self"]);expect(prisma.employeeLabelAssignment.findMany).not.toHaveBeenCalled();
});
