import {parseTemplateViewerRules,templateDepartmentPath,templateViewerDepartmentIds} from "./attendance-template-columns";
const departments=[{id:"company",name:"Company",parentId:null,permissionStructure:"company"},{id:"branch-a",name:"A",parentId:"company",permissionStructure:"branch"},{id:"a1",name:"A1",parentId:"branch-a",permissionStructure:"department"},{id:"a2",name:"A2",parentId:"branch-a",permissionStructure:"department"},{id:"branch-b",name:"B",parentId:"company",permissionStructure:"branch"}];
describe("template viewer filters",()=>{
 it("keeps branch and department restrictions distinct",()=>{
  expect(templateViewerDepartmentIds("a1","branch",departments)).toEqual(["branch-a","a1","a2"]);
  expect(templateViewerDepartmentIds("a1","department",departments)).toEqual(["a1"]);
  expect(templateViewerDepartmentIds("a1","company",departments)).toEqual(departments.map(x=>x.id));
  expect(templateViewerDepartmentIds("a1","all",departments)).toBeNull();
 });
 it("handles invalid stored rules and cycles without widening the configured scope",()=>{
  expect(parseTemplateViewerRules([{employeeId:"e",mode:"department"},{employeeId:"bad",mode:"all-data"},null])).toEqual([{employeeId:"e",mode:"department"}]);
  expect(templateDepartmentPath("a",[{id:"a",name:"A",parentId:"b",permissionStructure:"department"},{id:"b",name:"B",parentId:"a",permissionStructure:"department"}])).toHaveLength(2);
 });
});
