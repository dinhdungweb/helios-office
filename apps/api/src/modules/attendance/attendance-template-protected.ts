import {profileReferences} from "./attendance-template-profile";
import {readsMonthKeys,salaryKeys} from "./attendance-template-finance";
import type {compileTemplateFormulas} from "./attendance-template-formulas";
import {missionFields} from "./attendance-template-mission-hours";

// Use the same restriction for template discovery, validation and frozen
// snapshots. Never make request details available just by sharing a board.
export function requiresProtectedReport(rows:ReturnType<typeof compileTemplateFormulas>){
  return readsMonthKeys(rows,salaryKeys) || missionFields(rows).size>0 || profileReferences(rows).size>0;
}
