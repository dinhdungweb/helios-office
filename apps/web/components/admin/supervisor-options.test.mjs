import test from "node:test";
import assert from "node:assert/strict";
import {supervisorOptions} from "./supervisor-options.ts";
const options=[
  {value:"none",label:"Chưa gán"},
  {value:"a",label:"Đỗ Anh",description:"13155 · QA",department:"QA"},
  {value:"b",label:"QA B",department:"QA"},
  {value:"@position:p",label:"QA kỹ thuật"},
  {value:"@permission:g",label:"QA nhóm"}
];
test("AT-26 supervisors separate direct employee selection from permission groups",()=>{
  const empty=supervisorOptions(options," ",[]);
  assert.deepEqual([...empty.departments.keys()],["QA"]);
  assert.deepEqual(empty.departments.get("QA"),options.slice(1,3));
  assert.deepEqual(empty.groups,[options[4]]);
  assert.deepEqual(supervisorOptions(options,"13155",[]).users,[options[1]]);
  assert.deepEqual(supervisorOptions(options,"do anh",[]).users,[options[1]]);
});
test("AT-26 search chips can be combined and do not narrow the group tab",()=>{
  const match=(kinds)=>supervisorOptions(options,"QA",kinds).users;
  assert.deepEqual(match(["Vị trí"]),[options[3]]);
  assert.deepEqual(match(["Nhân sự"]),options.slice(1,3));
  assert.deepEqual(match(["Nhân sự","Vị trí"]),match([]));
  assert.deepEqual(match([]),options.slice(1,4));
  assert.deepEqual(supervisorOptions(options,"13155",["Vị trí"]).groups,[options[4]]);
});
test("relative positions never appear as people or department members",async()=>{
  const {variants}=await import("../../lib/attendance-template-viewer-options.ts");
  const roles=variants({id:"@position:p",name:"QA",category:"Vị trí"}).map(r=>({value:r.id,label:r.name,description:r.code}));
  const input=[...options,...roles];
  assert.equal(supervisorOptions(input,"QA",["Vị trí"]).users.length,5);
  assert.deepEqual(supervisorOptions(input,"QA",["Nhân sự"]).users,options.slice(1,3));
  assert.equal(supervisorOptions(input,"cung chi nhanh",[]).users[0].value,"@positionRelative:p:branch");
  assert.equal(supervisorOptions(input,"",[]).departments.size,1);
});
