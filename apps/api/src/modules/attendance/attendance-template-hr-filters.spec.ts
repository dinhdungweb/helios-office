import {TEMPLATE_HR_FILTERS,templateHrFilterValues,usesTemplateHrFilters,canReadTemplateHrFilters} from "./attendance-template-hr-filters";
import {visibleAttendanceTemplates} from "./attendance-template-access";
import {SENSITIVE_PROFILE_KEYS} from "../employee-records/profile-data-split";
import {validTemplateFilter,templateFilterWhere,templateRelativeDateMatches,type TemplateFilterCondition} from "./attendance-template-filters";

describe("AT-26 HR conditions respect the existing profile permission",()=>{
 it("requires an actual company grant, even for an owner claiming a permission or a self fallback",async()=>{
  const scopes={grantsFor:jest.fn().mockResolvedValue([])},user={account:{id:"u",adminRole:"user",effectivePermissionKeys:["employees.department.manage"]}};
  expect(await canReadTemplateHrFilters(scopes as never,user as never)).toBe(false);
  scopes.grantsFor.mockResolvedValue([{key:"employees.department.manage",scope:"department"}] as never);
  expect(await canReadTemplateHrFilters(scopes as never,user as never)).toBe(false);
  scopes.grantsFor.mockResolvedValue([{key:"employees.department.manage",scope:"company"}] as never);
  expect(await canReadTemplateHrFilters(scopes as never,user as never)).toBe(true);
  scopes.grantsFor.mockResolvedValue([]);expect(await canReadTemplateHrFilters(scopes as never,user as never)).toBe(false);
  expect(await canReadTemplateHrFilters(scopes as never,{account:{adminRole:"system_admin"}} as never)).toBe(true);
 });
 it("restricts the entire HR-filtered template, including configuration and membership, at the visibility predicate",()=>{
  const user={account:{id:"u",employeeId:"e",adminRole:"user"}};
  expect(visibleAttendanceTemplates(user as never)).toEqual({AND:[{OR:[{createdById:"u"},{viewerIds:{has:"e"}}]},{hrFilters:false},{customFilters:false},{accessRestrictions:{none:{kind:"salary"}}}]});
  expect(visibleAttendanceTemplates(user as never,true)).toEqual({AND:[{OR:[{createdById:"u"},{viewerIds:{has:"e"}}]},{customFilters:false},{accessRestrictions:{none:{kind:"salary"}}}]});
  expect(visibleAttendanceTemplates(user as never,true,true)).toEqual({AND:[{OR:[{createdById:"u"},{viewerIds:{has:"e"}}]},{accessRestrictions:{none:{kind:"salary"}}}]});
  expect(visibleAttendanceTemplates({account:{adminRole:"system_admin"}} as never)).toEqual({});
 });
 it("classifies an indirect private date comparison as restricted",()=>{
  const group=(field:string,ids:string[]=[])=>[{conditions:[{field,ids}]}];
  expect(usesTemplateHrFilters(group("hrPhone"))).toBe(true);
  expect(usesTemplateHrFilters(group("currentDate",["hrBirthDate","-","7"]))).toBe(true);
  expect(usesTemplateHrFilters(group("currentDate",["startDate","-","7"]))).toBe(false);
  expect(usesTemplateHrFilters(group("code",["hrBirthDate"]))).toBe(false);
 });
 it("reads only registered profile facts, retaining source text types and excluding numbers/ciphers outside the registry",()=>{
  expect(Object.values(TEMPLATE_HR_FILTERS).some(field=>SENSITIVE_PROFILE_KEYS.includes(field.key))).toBe(false);
  const actual=templateHrFilterValues({profileCode:" QA ",birthDate:"29/02/2000",gender:"female",height:"170 cm",heartRate:"70 bpm",bloodPressure:"120/80",skillCoefficient:"1.5",email:"pii:encrypted",taxCode:"secret",compensationAmount:"secret",customUnregistered:"secret"});
  expect(actual.values).toMatchObject({hrProfileCode:"QA",hrBirthDate:"2000-02-29",hrGender:["female"],hrHeight:"170 cm",hrHeartRate:"70 bpm",hrBloodPressure:"120/80",hrSkillCoefficient:"1.5",hrEmail:null});
  expect(actual.labels.hrGender).toMatchObject({female:"Nữ"});
  expect(JSON.stringify(actual)).not.toContain("secret");expect(JSON.stringify(actual)).not.toContain("pii:");
  expect(templateHrFilterValues({birthDate:"30/02/2026",skillCoefficient:"Infinity"}).values).toMatchObject({hrBirthDate:null,hrSkillCoefficient:null});
 });
});

describe("AT-26 current day compared with another date plus/minus calendar days",()=>{
 const c=(operator:TemplateFilterCondition["operator"],ids:string[]):TemplateFilterCondition=>({field:"currentDate",operator,ids});
 it("compares company calendar dates across leap days, without inventing a value when the reference is absent",()=>{
  expect(templateRelativeDateMatches("2024-02-29","2024-03-01",c("eq",["startDate","+","1"]))).toBe(true);
  expect(templateRelativeDateMatches("2026-12-18","2026-12-11",c("gte",["endDate","-","7"]))).toBe(true);
  expect(templateRelativeDateMatches("2026-12-18","2026-12-11",c("gt",["endDate","-","7"]))).toBe(false);
  expect(templateRelativeDateMatches(null,"2026-12-11",c("lte",["endDate","-","7"]))).toBe(false);
  expect(templateFilterWhere(c("gte",["startDate","+","1"]))).toEqual({id:{in:[]}});
 });
 it("rejects nested/unknown fields, unsupported operators, missing references and invalid offsets",()=>{
  for(const ids of [["currentDate","-","0"],["taxCode","+","1"],["","-","0"],["startDate","?","1"],["startDate","-","-1"],["startDate","+","1.5"],["startDate","+","36501"]])expect(validTemplateFilter(c("gte",ids))).toBe(false);
  expect(validTemplateFilter(c("between",["startDate","+","0"]))).toBe(false);
  expect(validTemplateFilter(c("empty",[]))).toBe(false);
  expect(validTemplateFilter(c("gte",["hrBirthDate","-","0"]))).toBe(true);
 });
});
