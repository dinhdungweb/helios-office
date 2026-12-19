import {test} from "node:test";
import assert from "node:assert/strict";
import {gradeOptions} from "./personnel-grades.ts";
import {discardGradeChoices, makeSalaryDrafts, salaryEditPayload} from "./personnel-salary-drafts.ts";

const grade = {id:"g",code:"QA_HR04_1912_G",name:"Thử",editable:false,kind:"fixed",levels:[{level:2,amount:2002000}]};
const meta = {gradeId:"g",gradeLevel:2,gradeCode:"QA_HR04_1912_G",gradePositionId:"qa"};
const snapshot = {id:"base",kind:"salary",componentId:"basic",amount:2002000,...meta};
const profile = {permissions:{canManage:true},history:[{id:"p",sourceType:"manual",effectiveFrom:"2026-12-19",effectiveTo:null,lines:[snapshot]}]};
test("HR-04 Trial badge lists fixed, interval and coefficient amounts with Vietnamese separators",()=>{
  const items = [grade,{...grade,kind:"range",id:"r",levels:[{level:1,min:2000000,max:2750000}]},
    {...grade,kind:"coefficient",id:"c",levels:[{level:3,coefficient:2,amount:4000000}]}];
  const labels=gradeOptions({items,componentId:"basic"}).map(choice=>choice.label);
  assert.equal(labels[0],"QA_HR04_1912_G · Bậc 2 — 2.002.000");
  assert.match(labels[1],/2\.000\.000 – 2\.750\.000/);
  assert.match(labels[2],/4\.000\.000/);
});
test("HR-04 historical selection survives a move or catalog edit and is never repriced by note edits",()=>{
  const groups=makeSalaryDrafts(profile);
  assert.deepEqual(salaryEditPayload(profile,groups,"grade","new-position"),{ok:true});
  groups[0].note="Giữ bậc cũ";
  const result=salaryEditPayload(profile,groups,"grade","new-position");
  assert.deepEqual(result.changes.groups[0].lines,[{componentId:"basic",amount:2002000,gradeId:"g",gradeLevel:2}]);
});
test("HR-04 same-amount grade change is sent and draft transfer blocks a stale selection",()=>{
  const groups=makeSalaryDrafts(profile);
  groups[0].lines[0].gradeLevel=3;
  assert.equal(salaryEditPayload(profile,groups,"grade","qa").changes.groups[0].lines[0].gradeLevel,3);
  assert.equal(salaryEditPayload(profile,groups,"grade","other").ok,false);
  assert.equal(salaryEditPayload(profile,groups,"fixed","qa").ok,false);
});
test("HR-04 checks an allowed salary band and duplicate selections before saving the core profile",()=>{
  const groups=makeSalaryDrafts(profile);
  const line=groups[0].lines[0];
  Object.assign(line,{gradeMin:2000000,gradeMax:2750000,amount:"2750001"});
  assert.match(salaryEditPayload(profile,groups,"grade","qa").error,/khoảng/);
  line.amount="2750000";
  assert.equal(salaryEditPayload(profile,groups,"grade","qa").ok,true);
  groups[0].lines.push({...line,key:"b"});
  assert.match(salaryEditPayload(profile,groups,"grade","qa").error,/một bậc/);
});

test("HR-04 switching positions or pay methods clears only draft grade amounts and preserves history",()=>{
  const groups=makeSalaryDrafts(profile);
  Object.assign(groups[0].lines[0],{gradeLevel:3,amount:"2184000"});
  const offset={key:"other",kind:"salary",componentId:"net",amount:"4025000"};
  groups[0].lines.push(offset);
  groups.push({key:"next",lines:[{...groups[0].lines[0],key:"next-line"}]});
  const next=discardGradeChoices(profile,groups);
  assert.deepEqual(next[0].lines,[makeSalaryDrafts(profile)[0].lines[0],offset]);
  assert.deepEqual(next[1].lines,[{key:"next-line",kind:"salary",componentId:"",amount:""}]);
  assert.equal(groups[0].lines[0].gradeLevel,3);
});
