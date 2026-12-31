import assert from "node:assert/strict";
import { test } from "node:test";
import { newProfileRow, profileCustomValues } from "./employee-profile-custom.ts";

const health = { id: "health", type: "tableplus", children: [{id:"result"}, {id:"examiner"}] };
const fields = [{id:"managers", type:"users"}, health, {id:"hours", type:"radio"}];
const row = value => ({fieldId: "health", fieldVersion: 2, version: 4, value});

test("HR-35 blank draft rows never create a health record", () => {
  const blank = newProfileRow(health);
  assert.deepEqual(blank, {result:null, examiner:null});
  for (const value of [null, [], [blank], [{result:" ",examiner:[]}]] ) {
    assert.deepEqual(profileCustomValues(fields,[row(value)]),[row(null)]);
  }
});

test("HR-35 preserves row order, reference IDs and versions across edits", () => {
  const a = {result:"QA A",examiner:"qa-1"}, b = {result:"QA B",examiner:"qa-2"};
  const managers = {...row(["qa-1","qa-2"]),fieldId:"managers"};
  const hours = {...row("48"),fieldId:"hours"};
  const before = [managers,row([a,newProfileRow(health),b]),hours];
  assert.deepEqual(profileCustomValues(fields,before),[managers,row([a,b]),hours]);
  assert.equal(before[1].value.length,3);
});

test("HR-35 retains partial rows for validation and meaningful defaults including zero", () => {
  const draft = newProfileRow({...health,children:[{id:"result",defaultValue:0},{id:"examiner"}]});
  const entries = [row([draft,{result:null,examiner:"qa-2"}])];
  assert.deepEqual(profileCustomValues(fields,entries),entries);
});

test("HR-35 never sends a field the system fills from the department", () => {
  const typed = {id:"note",type:"char",children:[]}, automatic = {id:"block",type:"department",children:[],autoDepartmentLevel:2};
  const entry = fieldId => ({fieldId,fieldVersion:1,version:1,value:"x"});
  assert.deepEqual(profileCustomValues([typed,automatic],[entry("note"),entry("block")]),[entry("note")]);
});
