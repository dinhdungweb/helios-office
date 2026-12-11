import {completedProfileMonths,profileAnnualDate} from "./attendance-profile-calendar";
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
