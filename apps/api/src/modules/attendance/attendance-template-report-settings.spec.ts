import {templateDisplay,templateDisplayCell,templateRound,dailyOvertimeLimit} from "./attendance-template-report-settings";
describe("template report settings",()=>{
 it("preserves scaled overtime and never rounds ordinary work to a block",()=>{
  expect(templateRound(0.015625)).toBe(0.015625);
  expect(templateRound(0.82)).toBe(0.82);
  expect(templateDisplayCell("hours_total",0.82,450,90,0.2)).toBe(9);
  expect(templateDisplayCell("work_total",0.82,450,90,0.2)).toBe(1.02);
  expect(templateDisplayCell("work_total",0.82,450,90,null)).toBeNull();
 });
 it("inherits global display choices",()=>{
  expect(templateDisplay("default","total_minutes")).toBe("minutes_total");
  expect(templateDisplay("hours_shift","total_minutes")).toBe("hours_shift");
 });
 it("computes configurable warnings and reports unknown if shift unavailable",()=>{
  expect(dailyOvertimeLimit("standard",480)).toBe(240);
  expect(dailyOvertimeLimit("weekly",480)).toBe(240);
  expect(dailyOvertimeLimit("hazardous",480)).toBe(60);
  expect(dailyOvertimeLimit("standard",0)).toBeNull();
 });
});
