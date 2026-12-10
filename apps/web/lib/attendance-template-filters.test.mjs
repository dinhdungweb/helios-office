import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
require("ts-node").register({transpileOnly:true,skipProject:true,compilerOptions:{module:"CommonJS",moduleResolution:"node"}});
const {TEMPLATE_FILTER_FIELDS,matchTemplateFilter,filterOperators}=require("./attendance-template-filters.ts");
const {TEMPLATE_FILTER_FIELDS:API_FIELDS,validTemplateFilter}=require("../../api/src/modules/attendance/attendance-template-filters.ts");
const person={id:"sample",code:"HL-002",fullName:"QA Nhân sự",department:{id:"d",name:"HCNS"},position:null,jobTitle:null,filterValues:{status:"active",startDate:"2023-09-01",attendanceCode:null,createdAt:"2026-12-09"}};
const match=(field,operator,ids)=>matchTemplateFilter(person,{field,operator,ids},"2026-12-10");
test("attendance filter menu includes safe HR metadata and the appropriate operators",()=>{
 assert.equal(TEMPLATE_FILTER_FIELDS.length,18);
 assert.deepEqual(Object.fromEntries(TEMPLATE_FILTER_FIELDS.map(f=>[f.value,f.kind])),API_FIELDS);
 for(const field of TEMPLATE_FILTER_FIELDS) for(const operator of filterOperators(field.value)){
   const ids=field.kind==="catalog"?[field.value==="status"?"active":"sample"]:field.kind==="text"?["sample"]:operator.value==="between"?["2026-12-01","2026-12-02"]:["eq","before","after"].includes(operator.value)?["2026-12-01"]:[];
   assert.equal(validTemplateFilter({field:field.value,operator:operator.value,ids}),true,`${field.value}/${operator.value}`);
 }
 assert.deepEqual(filterOperators("status").map(o=>o.value),["in","notIn"]);
 assert.ok(filterOperators("startDate").some(o=>o.value==="next_year"));
 assert.ok(filterOperators("fullName").some(o=>o.value==="notContains"));
});
test("attendance roster text and catalog filters use the real values",()=>{
 assert.equal(match("code","contains",["hl-002"]),true);
 assert.equal(match("code","notContains",["hl-002"]),false);
 assert.equal(match("code","eq",["HL_002"]),false);
 assert.equal(match("status","in",["active"]),true);
 assert.equal(match("status","notIn",["active"]),false);
 assert.equal(match("position","notIn",["p"]),true);
 assert.equal(match("attendanceCode","notContains",["ABC"]),true);
});
test("attendance roster date predicates support relative days and reject incomplete or invalid ranges",()=>{
 assert.equal(match("startDate","between",["2023-09-01","2023-09-01"]),true);
 assert.equal(match("startDate","between",["2023-09-01",""]),false);
 assert.equal(match("startDate","past",[]),true);
 assert.equal(match("createdAt","current_week",[]),true);
 assert.equal(match("createdAt","next_month",[]),false);
 assert.equal(match("startDate","eq",["2026-02-30"]),false);
});

const {rosterFilterResult,replaceRosterOnFilter}=require("./attendance-template-roster.ts");
const rosterPeople=[person,{id:"sample2",code:"HL-003",fullName:"QA 2",department:{id:"d2",name:"Sales"},position:null,jobTitle:null,filterValues:{status:"active",startDate:"2025-01-01"}}];
test("roster starts blank and automatically replaces membership only for actual condition changes",()=>{
 const blank=rosterFilterResult(rosterPeople,[{conditions:[{field:"department",operator:"in",ids:[]}]}],"2026-12-10");
 assert.equal(blank.active,false);assert.deepEqual(blank.ids,[]);assert.equal(replaceRosterOnFilter("[]",blank),null);
 const first=rosterFilterResult(rosterPeople,[{conditions:[{field:"department",operator:"in",ids:["d"]}]}],"2026-12-10");
 assert.deepEqual(replaceRosterOnFilter("[]",first),["sample"]);
 // Manual removals/changes are NOT overwritten just because an empty condition was added.
 const optional=rosterFilterResult(rosterPeople,[{conditions:[{field:"department",operator:"in",ids:["d"]},{field:"code",operator:"contains",ids:[]}]}],"2026-12-10");
 assert.equal(replaceRosterOnFilter(first.signature,optional),null);
 assert.deepEqual(replaceRosterOnFilter(first.signature,blank),[]);
});
test("roster supports AND/OR, zero matches, no duplicates, and no premature range selection",()=>{
 const result=rosterFilterResult(rosterPeople,[{conditions:[{field:"department",operator:"in",ids:["d","d2"]},{field:"code",operator:"contains",ids:["HL-002"]}]},{conditions:[{field:"code",operator:"eq",ids:["HL-003"]}]},{conditions:[{field:"status",operator:"in",ids:["active"]}]}],"2026-12-10");
 assert.deepEqual(result.ids,["sample","sample2"]);
 const none=rosterFilterResult(rosterPeople,[{conditions:[{field:"code",operator:"eq",ids:["missing"]}]}],"2026-12-10");
 assert.equal(none.active,true);assert.deepEqual(none.ids,[]);
 const incomplete=rosterFilterResult(rosterPeople,[{conditions:[{field:"startDate",operator:"between",ids:["2023-01-01",""]}]}],"2026-12-10");
 assert.equal(incomplete.ready,false);assert.equal(replaceRosterOnFilter(result.signature,incomplete),null);
});
