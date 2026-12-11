import {templateStandardFor,validateTemplateStandards,type TemplateStandardRule} from "./attendance-template-standards";
import {datesBetween} from "../shifts/shift-resolver";
const rule=(mode:TemplateStandardRule["mode"],expression=""):TemplateStandardRule=>({mode,expression,departmentIds:[],positionIds:[]});
const person={departmentId:"d",positionId:"p"},dates=datesBetween("2026-12-01","2026-12-31");
describe("template-specific standard workdays",()=>{
 it.each< [TemplateStandardRule["mode"],string,number] >([
  ["cycle_sunday","",27],["cycle_weekend","",23],["cycle_half_saturday","",25],["cycle_sunday_adjustment","1",26],["scheduled_shifts","",22],["cycle_rest_days","",23],["custom","=TOTAL_DAY-TOTAL_SUNDAY-TOTAL_SATURDAY",23]
 ])("evaluates observed cycle mode %s",(mode,expression,units)=>expect(templateStandardFor([rule(mode,expression)],person,dates,[1,2,3,4,5],22)).toEqual({units,issue:null}));
 it.each< [TemplateStandardRule["mode"],number] >([["start_sunday",26],["start_weekend",21],["end_sunday",24],["end_weekend",20]])("uses the full boundary month for %s",(mode,units)=>{
  expect(templateStandardFor([rule(mode)],person,datesBetween("2027-01-26","2027-02-25"),[1,2,3,4,5],0)).toEqual({units,issue:null});
 });
 it("prefers a more specific department and position group and does not invent unmatched values",()=>{
  const rules=[rule("custom","26"),{...rule("custom","25"),departmentIds:["d"]},{...rule("custom","24"),departmentIds:["d"],positionIds:["p"]}];
  expect(templateStandardFor(validateTemplateStandards(rules),person,dates,[1,2,3,4,5],0)?.units).toBe(24);
  expect(templateStandardFor([{...rule("cycle_sunday"),departmentIds:["other"]}],person,dates,[],0)).toBeNull();
 });
 it("rejects duplicate groups and unknown formula sources, reports runtime errors",()=>{
  expect(()=>validateTemplateStandards([rule("cycle_sunday"),rule("cycle_weekend")])).toThrow("trùng đối tượng");
  expect(()=>validateTemplateStandards([rule("custom","=SALARY/30")])).toThrow("SALARY");
  expect(()=>validateTemplateStandards([rule("cycle_sunday_adjustment","-1")])).toThrow("0 đến 62");
  expect(templateStandardFor([rule("custom","=1/0")],person,dates,[],0)?.units).toBeNull();
  expect(templateStandardFor([rule("custom","-1")],person,dates,[],0)?.issue).toBeTruthy();
 });
 it("requires an explicit Excel expression for custom standards, so bare keywords cannot silently become numbers",()=>{
  expect(()=>validateTemplateStandards([rule("custom","TOTAL_DAY")])).toThrow("dấu =");
  expect(templateStandardFor([rule("custom","TOTAL_DAY")],person,dates,[],0)?.units).toBeNull();
  expect(templateStandardFor(validateTemplateStandards([rule("custom","=TOTAL_DAY")]),person,dates,[],0)?.units).toBe(31);
 });
});
