import {normalizeEmployeeField} from "./employee-field-values";
import {employeeFieldFilterMetadata,employeeFieldFilterSpecs,employeeFieldFilterValues,isEmployeeFieldRef,matchEmployeeFieldFilter,usesEmployeeFieldFilters,validEmployeeFieldFilter} from "./employee-field-filters";
import type {EmployeeFieldView} from "./employee-fields.service";

const id="11111111-1111-4111-8111-111111111111";
const view=(type:string,extra:Record<string,unknown>={}):EmployeeFieldView=>({...normalizeEmployeeField({name:"QA",type,...extra}),id,active:true,version:1,createdAt:"2026-12-11T00:00:00Z",updatedAt:"2026-12-11T00:00:00Z"});
const condition=(operator:string,ids:string[]=[])=>({field:"customField",operator,ids:[id,...ids]});

describe("registered custom field attendance filters",()=>{
 it("uses stable IDs and table child paths; no arbitrary profile JSON key",()=>{
  const specs=employeeFieldFilterSpecs([view("tableplus",{children:[{name:"Ngày chuyển",type:"date"},{name:"Điểm",type:"real"}]})]);
  expect(specs.map(spec=>spec.kind)).toEqual(["date","number"]);
  expect(specs[0].label).toBe("[QA] Ngày chuyển");expect(isEmployeeFieldRef(specs[0].ref)).toBe(true);
  expect(isEmployeeFieldRef("profileData.bankAccountNumber")).toBe(false);
  expect(usesEmployeeFieldFilters([{conditions:[{field:"currentDate",operator:"gte",ids:["custom:"+specs[0].ref,"+","2"]}]}])).toBe(true);
 });
 it("returns field metadata without profile values or defaults",()=>{
  const spec=employeeFieldFilterSpecs([view("char",{defaultValue:"DO_NOT_LEAK_DEFAULT"})])[0];
  expect(employeeFieldFilterMetadata(spec)).toMatchObject({ref:id,label:"QA",kind:"text"});
  expect(JSON.stringify(employeeFieldFilterMetadata(spec))).not.toContain("DO_NOT_LEAK_DEFAULT");
 });
 it("compares exact decimals beyond the floating point precision boundary",()=>{
  const spec=employeeFieldFilterSpecs([view("money")])[0];
  expect(matchEmployeeFieldFilter(condition("gt",["9007199254740992"]),spec,["9007199254740993"],"2026-12-11")).toBe(true);
  expect(matchEmployeeFieldFilter(condition("eq",["9007199254740992"]),spec,["9007199254740993"],"2026-12-11")).toBe(false);
  expect(validEmployeeFieldFilter(condition("between",["9007199254740993","9007199254740992"]),spec)).toBe(false);
  expect(matchEmployeeFieldFilter(condition("neq",["1"]),spec,["1","2"],"2026-12-11")).toBe(false);
  expect(matchEmployeeFieldFilter(condition("neq",["3"]),spec,["1","2"],"2026-12-11")).toBe(true);
  expect(matchEmployeeFieldFilter(condition("eq",["0"]),spec,["0"],"2026-12-11")).toBe(true);
  expect(matchEmployeeFieldFilter(condition("empty"),spec,["0"],"2026-12-11")).toBe(false);
 });
 it("compares visible editor text and keeps literal strings intact",()=>{
  const editor=employeeFieldFilterSpecs([view("editor")])[0],literal=employeeFieldFilterSpecs([view("char")])[0];
  const raw='<p>A &amp; B <strong>đậm</strong></p>';
  expect(employeeFieldFilterValues(editor,raw)).toEqual(["A & B đậm"]);
  expect(employeeFieldFilterValues(literal,raw)).toEqual([raw]);
  expect(matchEmployeeFieldFilter(condition("contains",["A & B"]),editor,employeeFieldFilterValues(editor,raw),"2026-12-11")).toBe(true);
 });
 it("keeps all table row values and excludes any matching forbidden text",()=>{
  const spec=employeeFieldFilterSpecs([view("tableplus",{children:[{name:"Phân loại",type:"char"}]})])[0];
  const values=employeeFieldFilterValues(spec,[{[spec.childId!]:"A"},{[spec.childId!]:"B"}]);
  const c=(operator:string,ids:string[])=>({field:"customField",operator,ids:[spec.ref,...ids]});
  expect(values).toEqual(["A","B"]);
  expect(matchEmployeeFieldFilter(c("notContains",["A"]),spec,values,"2026-12-11")).toBe(false);
  expect(matchEmployeeFieldFilter(c("notContains",["C"]),spec,values,"2026-12-11")).toBe(true);
 });
 it("validates real option IDs instead of accepting display labels",()=>{
  const spec=employeeFieldFilterSpecs([view("options",{multiple:true,options:[{value:"a",label:"Giỏi"},{value:"b",label:"Khá"}]})])[0];
  expect(validEmployeeFieldFilter(condition("in",["Giỏi"]),spec)).toBe(false);
  expect(matchEmployeeFieldFilter(condition("notIn",["a"]),spec,["a","b"],"2026-12-11")).toBe(false);
  expect(matchEmployeeFieldFilter(condition("in",["b"]),spec,["a","b"],"2026-12-11")).toBe(true);
 });
 it("uses company calendar date arithmetic for relative custom dates",()=>{
  const spec=employeeFieldFilterSpecs([view("date")])[0],c={field:"currentDate",operator:"eq",ids:["custom:"+id,"+","2"]};
  expect(validEmployeeFieldFilter(c,spec)).toBe(true);
  expect(matchEmployeeFieldFilter(c,spec,["2026-12-09"],"2026-12-11")).toBe(true);
  expect(matchEmployeeFieldFilter(c,spec,["2026-12-10"],"2026-12-11")).toBe(false);
  expect(validEmployeeFieldFilter(c,employeeFieldFilterSpecs([view("char")])[0])).toBe(false);
 });
 it.each([['time','23:00','22:00','24:00'],['monthyear','2027-01','2026-12','2026-13']])("compares %s with its own value format",(type,raw,low,bad)=>{
  const spec=employeeFieldFilterSpecs([view(type)])[0];
  expect(matchEmployeeFieldFilter(condition("after",[low]),spec,[raw],"2026-12-11")).toBe(true);
  expect(validEmployeeFieldFilter(condition("eq",[bad]),spec)).toBe(false);
 });
 it("rejects unknown field paths and mismatched operators",()=>{
  const spec=employeeFieldFilterSpecs([view("date")])[0];
  expect(validEmployeeFieldFilter({...condition("eq",["2026-12-11"]),ids:[id+"/unknown","2026-12-11"]},spec)).toBe(false);
  expect(validEmployeeFieldFilter(condition("contains",["2026"]),spec)).toBe(false);
 });
});

it("AT-26 excludes missing legal entities on both contains and notContains",()=>{
 const ref="builtin:legalEntity";
 const spec=employeeFieldFilterSpecs([{...view("char"),id:ref}])[0];
 const match=(operator:string,values:string[])=>matchEmployeeFieldFilter({field:"customField",operator,ids:[ref,"qa"]},spec,values,"2026-12-14");
 for(const op of ["contains","notContains"])expect(match(op,[])).toBe(false);
 expect(match("contains",["QA Company"])).toBe(true);
 expect(match("notContains",["QA Company"])).toBe(false);
 expect(match("notContains",["Acme"])).toBe(true);
});
