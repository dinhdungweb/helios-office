import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
require("ts-node").register({transpileOnly:true,skipProject:true,compilerOptions:{module:"CommonJS",moduleResolution:"node"}});
const {TEMPLATE_FILTER_FIELDS,matchTemplateFilter,filterOperators}=require("./attendance-template-filters.ts");
const {TEMPLATE_FILTER_FIELDS:API_FIELDS,validTemplateFilter}=require("../../api/src/modules/attendance/attendance-template-filters.ts");
test("managed departments use organizational membership without account or manager requirements",()=>{
 const person={id:"qa",code:"QA",fullName:"QA",department:{id:"child",name:"Kế toán"},filterValues:{managedDepartment:["child","root"]}};
 assert.equal(TEMPLATE_FILTER_FIELDS.find(field=>field.value==="managedDepartment")?.label,"Phòng ban quản lý");
 assert.equal(API_FIELDS.managedDepartment,"catalog");
 for(const [operator,ids,want] of [["in",["root"],true],["in",["child"],true],["in",["other"],false],["notIn",["root"],false],["notIn",["other"],true],["empty",[],false],["notEmpty",[],true]]){
  const condition={field:"managedDepartment",operator,ids};assert.equal(validTemplateFilter(condition),true);assert.equal(matchTemplateFilter(person,condition),want);
 }
});
const person={id:"sample",code:"HL-002",fullName:"QA Nhân sự",department:{id:"d",name:"HCNS"},position:null,jobTitle:null,filterValues:{status:"active",startDate:"2023-09-01",attendanceCode:null,createdAt:"2026-12-09"}};
const match=(field,operator,ids)=>matchTemplateFilter(person,{field,operator,ids},"2026-12-10");
test("attendance filter menu includes safe HR metadata and the appropriate operators",()=>{
 assert.equal(TEMPLATE_FILTER_FIELDS.find(field=>field.value==="contractName")?.label,"Tên hợp đồng đang áp dụng");
 const {customField,...builtins}=API_FIELDS;assert.equal(customField,"custom");
 assert.deepEqual(Object.fromEntries(TEMPLATE_FILTER_FIELDS.map(f=>[f.value,f.kind])),builtins);
 for(const field of TEMPLATE_FILTER_FIELDS) for(const operator of filterOperators(field.value)){
   const ids=["empty","notEmpty"].includes(operator.value)?[]:field.kind==="catalog"?[field.value==="status"?"active":field.value==="hrDigitalContract"?"0":"sample"]:field.kind==="text"?["sample"]:field.kind==="relativeDate"?["startDate","-","0"]:field.kind==="number"?(operator.value==="between"?["2","10"]:["0.1"]):operator.value==="between"?["2026-12-01","2026-12-02"]:["eq","before","after"].includes(operator.value)?["2026-12-01"]:[];
   assert.equal(validTemplateFilter({field:field.value,operator:operator.value,ids}),true,`${field.value}/${operator.value}`);
 }
 assert.deepEqual(filterOperators("status").map(o=>o.value),["in","notIn","empty","notEmpty"]);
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

test("empty conditions need no input and distinguish nullable values from populated fields",()=>{
 assert.equal(match("attendanceCode","empty",[]),true);
 assert.equal(match("attendanceCode","notEmpty",[]),false);
 assert.equal(match("position","empty",[]),true);
 assert.equal(match("fullName","notEmpty",[]),true);
 assert.equal(match("startDate","empty",[]),false);
 assert.equal(validTemplateFilter({field:"department",operator:"empty",ids:[]}),true);
 assert.equal(validTemplateFilter({field:"department",operator:"empty",ids:["ignored"]}),false);
});

test("concurrent-role predicates agree for multiple values, exclusions and empty sets",()=>{
 const multi={...person,filterValues:{...person.filterValues,secondaryDepartment:["d1","d2"],secondaryPosition:[],contractType:"ct"},filterLabels:{secondaryDepartment:{d1:"Ban A",d2:"Ban B"}}};
 const match=(field,operator,ids)=>matchTemplateFilter(multi,{field,operator,ids},"2026-12-11");
 assert.equal(match("secondaryDepartment","in",["d2"]),true);
 assert.equal(match("secondaryDepartment","notIn",["d1"]),false);
 assert.equal(match("secondaryDepartment","notIn",["other"]),true);
 assert.equal(match("secondaryPosition","empty",[]),true);
 assert.equal(match("contractType","in",["ct"]),true);
});


test("fractional tenure uses all numeric operators identically on API and roster",()=>{
 const {templateFilterNumberMatches}=require("../../api/src/modules/attendance/attendance-template-filters.ts");
 const sample={...person,filterValues:{tenureYears:"0.1"}};
 for(const [op,ids,want] of [["eq",[".1"],true],["neq",["0.2"],true],["gt",["0.1"],false],["gte",["0.1"],true],["lt",["0.2"],true],["lte",["0"],false],["between",["0","0.2"],true],["between",["10","2"],false],["eq",["Infinity"],false]]){
  const c={field:"tenureYears",operator:op,ids};assert.equal(matchTemplateFilter(sample,c),want);assert.equal(templateFilterNumberMatches("0.1",c),want);
 }
 const numericPerson={...sample,filterValues:{tenureYears:"5"}};
 const result=rosterFilterResult([numericPerson],[{conditions:[{field:"tenureYears",operator:"between",ids:["2","10"]}]}]);
 assert.equal(result.ready,true);assert.deepEqual(result.ids,["sample"]);
 for(const ids of [["2",""],["10","2"],["NaN","10"]])assert.equal(rosterFilterResult([sample],[{conditions:[{field:"tenureYears",operator:"between",ids}]}]).ready,false);
});


test("current day reference/offset matches the API, including HR references and incomplete inputs",()=>{
 const {templateRelativeDateMatches}=require("../../api/src/modules/attendance/attendance-template-filters.ts");
 const person={...rosterPeople[0],filterValues:{startDate:"2024-02-29",hrBirthDate:"2000-12-01"}};
 for(const [operator,ids,today,want] of [["eq",["startDate","+","1"],"2024-03-01",true],["gt",["startDate","+","1"],"2024-03-01",false],["gte",["hrBirthDate","-","7"],"2026-12-11",true],["gte",["startDate","-","-1"],"2026-12-11",false]]){
  const c={field:"currentDate",operator,ids};assert.equal(matchTemplateFilter(person,c,today),want);assert.equal(templateRelativeDateMatches(person.filterValues[ids[0]],today,c),want);
 }
 const blank=rosterFilterResult([person],[{conditions:[{field:"currentDate",operator:"gte",ids:["","-","0"]}]}]);assert.equal(blank.active,false);
 const incomplete=rosterFilterResult([person],[{conditions:[{field:"currentDate",operator:"gte",ids:["startDate","-",""]}]}]);assert.equal(incomplete.ready,false);
 const sourceTypes=Object.fromEntries(TEMPLATE_FILTER_FIELDS.map(f=>[f.value,f.kind]));assert.equal(sourceTypes.hrHeight,"text");assert.equal(sourceTypes.hrHeartRate,"text");assert.equal(sourceTypes.hrSkillCoefficient,"number");
});

test("registered custom fields are never matched against attendance option profile values",()=>{
 const ref="11111111-1111-4111-8111-111111111111";
 assert.equal(TEMPLATE_FILTER_FIELDS.some(field=>field.value==="customField"),false);
 assert.equal(validTemplateFilter({field:"customField",operator:"eq",ids:["profileData.bankAccountNumber","123"]}),false);
 assert.deepEqual(rosterFilterResult([person],[{conditions:[{field:"customField",operator:"eq",ids:[ref]}]}]).ids,[]);
 const {activeRosterConditions}=require("./attendance-template-roster.ts");
 assert.deepEqual(activeRosterConditions([{conditions:[{field:"customField",operator:"eq",ids:[ref]}]}]),[]);
 assert.equal(activeRosterConditions([{conditions:[{field:"customField",operator:"empty",ids:[ref]}]}]).length,1);
});

test("Trial table fields display an unsupported control without changing the roster filter",()=>{
 const {activeRosterConditions}=require("./attendance-template-roster.ts");
 const table={field:"customField",operator:"unsupported",ids:["11111111-1111-4111-8111-111111111111"]};
 assert.deepEqual(activeRosterConditions([{conditions:[table]}]),[]);
 const existing={field:"code",operator:"eq",ids:["HL-002"]};
 assert.deepEqual(activeRosterConditions([{conditions:[existing,table]}]),[{conditions:[existing]}]);
});

test("keeps the original work-start date distinct from a subsequent return-to-work date",()=>{
 const person={id:"qa",code:"QA",fullName:"QA",filterValues:{workStartDate:"2026-01-01",returnDate:"2026-12-07"}};
 assert.equal(matchTemplateFilter(person,{field:"workStartDate",operator:"eq",ids:["2026-01-01"]}),true);
 assert.equal(matchTemplateFilter(person,{field:"workStartDate",operator:"eq",ids:["2026-12-07"]}),false);
});

test("Trial status choices contain eight real states and exclude the temporary-leave group header",()=>{
 const {FILTER_STATUS_LABELS}=require("./attendance-template-filters.ts");
 assert.equal(Object.keys(FILTER_STATUS_LABELS).length,8);
 assert.deepEqual(Object.values(FILTER_STATUS_LABELS),["Chờ nhận việc","Đang làm việc","Nghỉ thai sản","Nghỉ không lương dài hạn","Nghỉ đi nghĩa vụ quân sự","Nghỉ đi học","Nghỉ ốm đau","Nghỉ việc"]);
 assert.equal(validTemplateFilter({field:"status",operator:"in",ids:["0"]}),false);
 const leave={...person,filterValues:{...person.filterValues,status:["LEAVE_UNPAID"]}};
 assert.equal(matchTemplateFilter(leave,{field:"status",operator:"in",ids:["active"]},"2026-12-12"),false);
 assert.equal(matchTemplateFilter(leave,{field:"status",operator:"in",ids:["LEAVE_UNPAID"]},"2026-12-12"),true);
});


test("ordinary department filters use primary ancestry and show catalog labels, with legacy options fallback",()=>{
 const {filterValueLabel}=require("./attendance-template-filters.ts");
 const person={id:"qa",code:"QA",fullName:"QA",department:{id:"child",name:"Kế toán"},filterValues:{managedDepartment:["child","root"],secondaryDepartment:["other"]},filterLabels:{managedDepartment:{child:"Kế toán",root:"Công ty"}}};
 for(const [operator,ids,want] of [["in",["root"],true],["in",["child"],true],["in",["other"],false],["notIn",["root"],false],["notIn",["other"],true],["empty",[],false],["notEmpty",[],true]])assert.equal(matchTemplateFilter(person,{field:"department",operator,ids}),want);
 assert.equal(filterValueLabel(person,"department","root"),"Công ty");
 assert.equal(filterValueLabel(person,"department","child"),"Kế toán");
 assert.equal(filterValueLabel(person,"department","unknown"),"unknown");
 const legacy={id:"old",code:"OLD",fullName:"Old",department:{id:"child",name:"Kế toán"}};
 assert.equal(matchTemplateFilter(legacy,{field:"department",operator:"in",ids:["child"]}),true);
 assert.equal(filterValueLabel(legacy,"department","child"),"Kế toán");
});

test("numeric roster filters and API distinguish adjacent large catalog amounts without rounding",()=>{
 const {templateFilterNumberMatches}=require("../../api/src/modules/attendance/attendance-template-filters.ts");
 const {formatMinimumWageAmount}=require("./minimum-wage-format.ts");
 const amount="9007199254740993.25",person={id:"money",code:"QA",fullName:"QA",filterValues:{hrMinimumWageAmount:amount}};
 for(const [operator,ids,want] of [["eq",["9007199254740993.25"],true],["eq",["9007199254740993.24"],false],["gt",["9007199254740993.24"],true],["lt",["9007199254740993.26"],true],["between",["9007199254740993.24","9007199254740993.26"],true],["between",["9007199254740993.26","9007199254740993.24"],false]]){
  const c={field:"hrMinimumWageAmount",operator,ids};assert.equal(matchTemplateFilter(person,c),want);assert.equal(templateFilterNumberMatches(amount,c),want);
 }
 assert.equal(rosterFilterResult([person],[{conditions:[{field:"hrMinimumWageAmount",operator:"between",ids:["9007199254740993.26","9007199254740993.24"]}]}]).ready,false);
 for(const [left,right,want] of [["-0.00","0",true],["-.1","-0.10",true],["-9007199254740993.25","-9007199254740993.24",false],["0002.50","2.5",true]])assert.equal(matchTemplateFilter({...person,filterValues:{hrMinimumWageAmount:left}},{field:"hrMinimumWageAmount",operator:"eq",ids:[right]}),want);
 assert.equal(formatMinimumWageAmount(amount),"₫9,007,199,254,740,993.25");
});

test("Ký số uses the two profile flag values and never treats Không as an empty value",()=>{
 assert.equal(TEMPLATE_FILTER_FIELDS.find(field=>field.value==="hrDigitalContract")?.label,"Ký số");
 for(const value of ["0","1"]){
  const person={id:"qa",code:"QA",fullName:"QA",filterValues:{hrDigitalContract:value}};
  for(const [operator,ids,want] of [["in",[value],true],["in",[value==="0"?"1":"0"],false],["notIn",[value],false],["in",["0","1"],true],["empty",[],false],["notEmpty",[],true]]){
   const condition={field:"hrDigitalContract",operator,ids};assert.equal(validTemplateFilter(condition),true);assert.equal(matchTemplateFilter(person,condition),want);
  }
 }
 for(const ids of [["true"],["false"],["2"],["0","forged"]])assert.equal(validTemplateFilter({field:"hrDigitalContract",operator:"in",ids}),false);
});

test("Trial 13155 date choices preserve signed offsets, ignore an inactive row and keep older saved operators",()=>{
 const {dateConditionOptions,conditionOptions}=require("./attendance-condition-options.ts");
 const {activeRosterConditions,rosterFilterResult}=require("./attendance-template-roster.ts");
 const {templateRelativeDateMatches}=require("../../api/src/modules/attendance/attendance-template-filters.ts");
 assert.deepEqual(dateConditionOptions.map(o=>o.label),["bằng","trước ngày","sau ngày","trong khoảng","trước hiện tại","là hôm nay","sau ngày hiện tại","bằng hôm nay","trong tuần trước","trong tuần hiện tại","trong tuần sau","trong tháng trước","trong tháng hiện tại","trong tháng sau","trong năm trước","trong năm hiện tại","trong năm sau","không áp dụng"]);
 assert.deepEqual(conditionOptions("code","contains").map(o=>o.value),["contains","notContains"]);
 assert.ok(conditionOptions("startDate","empty").some(o=>o.value==="empty"));
 assert.ok(conditionOptions("code","eq").some(o=>o.value==="eq"));
 const employee={...person,filterValues:{startDate:"2025-01-01"}};
 const groups=(...conditions)=>[{conditions}];
 const offset=n=>({field:"startDate",operator:"todayOffset",ids:[n]});
 const today="2026-12-13";
 for(const [n,day,want] of [["-711",today,true],["-712",today,false],["+1","2024-12-31",true],["0","2025-01-01",true]]){
   const group=groups(offset(n));
   const c=activeRosterConditions(group)[0].conditions[0];
   assert.ok(validTemplateFilter(c));
   assert.equal(templateRelativeDateMatches("2025-01-01",day,c),want);
   assert.deepEqual(rosterFilterResult([employee],group,day).ids,want?[person.id]:[]);
 }
 for(const n of ["1.1","36501","--1"])assert.equal(rosterFilterResult([employee],groups(offset(n)),today).ready,false);
 const ref="a39fbc21-23d0-4a80-96ed-49b1803bb5b9";
 for(const n of ["-710","-709"]){
   const c=activeRosterConditions(groups({field:"customField",operator:"todayOffset",ids:[ref,n]}))[0].conditions[0];
   assert.deepEqual(c.ids,["custom:"+ref,"+",n.slice(1)]);
   assert.equal(templateRelativeDateMatches("2025-01-02",today,c),n==="-710");
 }
 const disabled={field:"customField",operator:"any",ids:[ref]};
 assert.deepEqual(activeRosterConditions(groups(disabled)),[]);
 assert.deepEqual(rosterFilterResult([employee],groups(disabled,offset("-711")),today).ids,[person.id]);
});

test("Trial 13155 strictly compares dates on either side of a signed offset",()=>{
 const {activeRosterConditions,rosterFilterResult}=require("./attendance-template-roster.ts");
 const {templateRelativeDateMatches}=require("../../api/src/modules/attendance/attendance-template-filters.ts");
 const {dateConditionOptions}=require("./attendance-condition-options.ts");
 assert.deepEqual(dateConditionOptions.map(o=>o.sectionLabel).filter(Boolean),["Ngày cụ thể","So với hôm nay","Tuần","Tháng","Năm"]);
 const employee={...person,filterValues:{startDate:"2025-01-02"}},today="2026-12-13";
 for(const [operator,n,want] of [["past","",true],["past","711",false],["past","710",false],["past","709",true],["past","-711",true],["future","",false],["future","-711",true],["future","-710",false],["future","-709",false]]){
   const group=[{conditions:[{field:"startDate",operator,ids:[n]}]}];
   const c=activeRosterConditions(group)[0].conditions[0];
   assert.equal(templateRelativeDateMatches("2025-01-02",today,c),want);
   assert.deepEqual(rosterFilterResult([employee],group,today).ids,want?[person.id]:[]);
 }
});

test("AT-26 profile options preserve the Trial order, roster values and existing local identifiers",()=>{
 const {VN_BANK_OPTIONS:options}=require("./vn-banks.ts");
 const {attendanceBank,attendanceBankOptions}=require("../../api/src/modules/employee-fields/attendance-banks.ts");
 const roster=attendanceBankOptions([],v=>v);
 assert.equal(roster.length,81);
 assert.equal(new Set(options.map(o=>o.value)).size,83);
 assert.deepEqual(options.slice(81).map(o=>o.value),["VBSP","CIMB"]);
 options.slice(0,81).forEach(({value,label,description,searchTerms},i)=>{
   assert.equal(roster[i].label,label);
   assert.ok(searchTerms.includes(description));
   assert.equal(attendanceBank(value)?.label,label);
   assert.equal(attendanceBank(value),attendanceBank(roster[i].value));
   assert.equal(attendanceBank(value),attendanceBank(description));
 });
 for(const value of ["VDB","MB","SHB","Kienlongbank","OceanBank","VietinBank","Cake by VPBank"]){
   assert.ok(options.some(o=>o.value===value),value);
 }
});
