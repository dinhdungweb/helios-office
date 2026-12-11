import {completedProfileMonths,profileAnnualDate,profileCurrentExperience} from "./attendance-profile-calendar";
import {templateHrFilterValues,usesTemplateHrFilters} from "./attendance-template-hr-filters";
import {templateFactMatches} from "./attendance-template-filter-facts";

describe("AT-26 derived profile calendar facts observed in Trial",()=>{
 const context={today:"2026-12-12",startDate:"2026-01-01"};
 it.each([
  ["01/01/1990","36","36.9"],
  ["31/12/1990","35","35.9"],
  ["20/11/1990","36","36"],
  ["11/10/1990","36","36.2"],
 ])("matches whole and fractional age for %s",(birthDate,years,fraction)=>{
  const facts=templateHrFilterValues({birthDate},context);
  expect(facts.values).toMatchObject({hrAgeYears:years,hrAgeFractionYears:fraction});
  expect(templateFactMatches(facts,{field:"hrAgeFractionYears",operator:"eq",ids:[fraction]})).toBe(true);
 });
 it("uses the current year even after an anniversary, clamps February 29 and preserves leap years",()=>{
  const facts=templateHrFilterValues({birthDate:"29/02/1992",startDate:"1980-02-03",hrJoiningAnniversary:"2099-01-01"},context);
  expect(facts.values).toMatchObject({hrCurrentBirthday:"2026-02-28",hrJoiningAnniversary:"2026-01-01"});
  expect(profileAnnualDate("1992-02-29","2028-12-12")).toBe("2028-02-29");
  expect(profileAnnualDate("2024-02-29","2027-01-01")).toBe("2027-02-28");
 });
 it("does not round partial months or use a fixed number of days per year",()=>{
  expect(completedProfileMonths("1990-11-20","2026-12-12")).toBe(432);
  expect(completedProfileMonths("1990-11-20","2026-12-20")).toBe(433);
  expect(completedProfileMonths("2026-01-31","2026-02-28")).toBe(0);
  expect(completedProfileMonths("2026-01-31","2026-03-01")).toBe(1);
 });
 it("fails closed for missing context, invalid, encrypted or future birth dates and does not trust stored derived values",()=>{
  const forged={birthDate:"2000-01-01",hrAgeYears:999,hrCurrentBirthday:"2099-01-01"};
  expect(templateHrFilterValues(forged).values).toMatchObject({hrAgeYears:null,hrAgeFractionYears:null,hrCurrentBirthday:null,hrJoiningAnniversary:null});
  for(const birthDate of ["30/02/1990","pii:cipher","2027-01-01",""]){
   expect(templateHrFilterValues({birthDate},context).values).toMatchObject({hrAgeYears:null,hrAgeFractionYears:null});
  }
  expect(templateHrFilterValues({},context).values.hrCurrentBirthday).toBeNull();
  expect(templateHrFilterValues(forged,{...context,today:"invalid",startDate:null}).values).toMatchObject({hrAgeYears:null,hrCurrentBirthday:null,hrJoiningAnniversary:null});
 });
 it("requires HR permission also when an anniversary is referenced by the current-day condition",()=>{
  expect(usesTemplateHrFilters([{conditions:[{field:"hrAgeYears",operator:"gte",ids:["18"]}]}])).toBe(true);
  expect(usesTemplateHrFilters([{conditions:[{field:"currentDate",operator:"eq",ids:["hrJoiningAnniversary","+","0"]}]}])).toBe(true);
 });
});

describe("AT-26 current experience from the controlled Trial profile",()=>{
 it.each([[undefined,"0.9"],["","0.9"],["1.25","2.1"],[1.26,"2.2"],["1.35","2.3"]])("matches Trial for prior experience %s",(previous,expected)=>{
  expect(profileCurrentExperience(previous,"2026-01-01","2026-12-12")).toBe(expected);
  const facts=templateHrFilterValues({previousExperienceYears:previous,hrCurrentExperienceYears:999},{today:"2026-12-12",startDate:"2026-01-01"});
  expect(facts.values.hrCurrentExperienceYears).toBe(expected);
  expect(templateFactMatches(facts,{field:"hrCurrentExperienceYears",operator:"eq",ids:[expected]})).toBe(true);
 });
 it("uses the primary joining date, does not count a partial month and requires HR access",()=>{
  expect(profileCurrentExperience(undefined,"2026-11-20","2026-12-12")).toBe("0");
  expect(profileCurrentExperience("1.26","2027-01-01","2026-12-12")).toBe("1.3");
  expect(usesTemplateHrFilters([{conditions:[{field:"hrCurrentExperienceYears",operator:"gte",ids:["2"]}]}])).toBe(true);
  expect(templateHrFilterValues({previousExperienceYears:1.26}).values.hrCurrentExperienceYears).toBeNull();
 });
 it("does not substitute zero for malformed stored experience or missing/invalid dates",()=>{
  for(const value of ["Infinity",Infinity,"pii:cipher","one",{},[],true])expect(profileCurrentExperience(value,"2026-01-01","2026-12-12")).toBeNull();
  expect(profileCurrentExperience(1,null,"2026-12-12")).toBeNull();
  expect(profileCurrentExperience(1,"2026-02-31","2026-12-12")).toBeNull();
  expect(profileCurrentExperience(1,"2026-01-01","invalid")).toBeNull();
 });
});
