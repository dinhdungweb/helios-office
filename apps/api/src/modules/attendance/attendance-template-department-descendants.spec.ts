import {withTemplateDepartmentDescendants} from "./attendance-template-department-descendants";
import {attendanceTemplateSubjectsForPeriod} from "./attendance-template-rules";
const base={subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[]};
const rows=[{id:"root",parentId:null},{id:"child",parentId:"root"},{id:"leaf",parentId:"child"},{id:"other",parentId:null}];
function setup(nodes=rows){
 const queryChildren=jest.fn(async({where}:{where:{parentId:{in:string[]}}})=>nodes.filter(row=>row.parentId&&where.parentId.in.includes(row.parentId)));
 return {prisma:{department:{findMany:queryChildren}},queryChildren};
}
it("includes descendants for both membership and exclusion without mutating saved groups",async()=>{
 const {prisma}=setup();const groups=[{conditions:[{field:"department",operator:"in",ids:["root"]},{field:"code",operator:"contains",ids:["QA"]}]},{conditions:[{field:"department",operator:"notIn",ids:["child"]}]}];
 const before=JSON.stringify(groups),expanded=await withTemplateDepartmentDescendants(prisma as never,{...base,criteriaGroups:groups});
 expect(expanded.criteriaGroups).toEqual([{conditions:[{field:"department",operator:"in",ids:["root","child","leaf"]},groups[0].conditions[1]]},{conditions:[{field:"department",operator:"notIn",ids:["child","leaf"]}]}]);expect(JSON.stringify(groups)).toBe(before);
});
it("expands legacy department IDs and preserves AND/OR and other selections",async()=>{
 const {prisma}=setup();for(const matchMode of ["and","or"]){const value=await withTemplateDepartmentDescendants(prisma as never,{...base,matchMode,departmentIds:["root"],positionIds:["position"]});expect(value.departmentIds).toEqual(["root","child","leaf"]);expect(value.matchMode).toBe(matchMode);expect(value.positionIds).toEqual(["position"]);}
});
it("preserves the existing period-overlap predicate for concurrent departments",async()=>{
 const {prisma}=setup();const value=await withTemplateDepartmentDescendants(prisma as never,{...base,includeSecondary:true,criteriaGroups:[{conditions:[{field:"department",operator:"in",ids:["root"]}]}]});
 const where=attendanceTemplateSubjectsForPeriod(value,"2026-12-01","2026-12-31");
 expect(JSON.stringify(where)).toContain('"departmentId":{"in":["root","child","leaf"]}');
 expect(JSON.stringify(where)).toContain('"startsOn":{"lte":"2026-12-31T00:00:00.000Z"}');expect(JSON.stringify(where)).toContain('"endsOn":{"gte":"2026-12-01T00:00:00.000Z"}');
});
it("does not query for list mode, non-department fields or empty operators",async()=>{
 const {prisma,queryChildren}=setup();for(const value of [{...base,subjectMode:"list",departmentIds:["root"]},{...base,criteriaGroups:[{conditions:[{field:"position",operator:"in",ids:["p"]}]}]},{...base,criteriaGroups:[{conditions:[{field:"department",operator:"empty",ids:[]}]}]}])expect(await withTemplateDepartmentDescendants(prisma as never,value)).toBe(value);
 expect(queryChildren).not.toHaveBeenCalled();
});
it("leaves malformed conditions to the existing fail-closed validator",async()=>{
 const {prisma,queryChildren}=setup();const value={...base,criteriaGroups:[{conditions:[{field:"department",operator:"unsupported",ids:["root"]}]}]};expect(await withTemplateDepartmentDescendants(prisma as never,value)).toBe(value);expect(queryChildren).not.toHaveBeenCalled();expect(attendanceTemplateSubjectsForPeriod(value,"2026-12-01","2026-12-31")).toEqual({id:{in:[]}});
});
it("handles cycles and shared roots without visiting a department repeatedly",async()=>{
 const {prisma,queryChildren}=setup([{id:"root",parentId:"child"},{id:"child",parentId:"root"},{id:"leaf",parentId:"child"}]);const value=await withTemplateDepartmentDescendants(prisma as never,{...base,departmentIds:["root","child"]});expect(new Set(value.departmentIds)).toEqual(new Set(["root","child","leaf"]));expect(queryChildren).toHaveBeenCalledTimes(2);
});
it("keeps unknown IDs literal so they cannot become an empty all-company filter",async()=>{
 const {prisma}=setup();const value=await withTemplateDepartmentDescendants(prisma as never,{...base,departmentIds:["unknown"]});expect(value.departmentIds).toEqual(["unknown"]);
});
