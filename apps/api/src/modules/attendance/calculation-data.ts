import type { AttendanceTemplate } from "@prisma/client";
import { IsOptional, IsUUID, Matches, ValidateIf } from "class-validator";
import type {
  TemplateFormulaScope,
  TemplateValues,
  TemplateFormulaRow,
} from "./attendance-template-formulas";
import type { AttendanceKeyword } from "./attendance-template-keywords";

export class CalculationFileDto {
  // Legacy records created by seedEmployees use emp-001, emp-002, etc.
  @ValidateIf((_dto, id: unknown) => typeof id !== "string" || !/^emp-[0-9]{3}$/.test(id))
  @IsUUID()
  employeeId!: string;
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/) month!: string;
  @IsOptional() @IsUUID() templateId?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) segmentFrom?: string;
}

export type CalculationTrace = {
  tables: Record<
    TemplateFormulaScope,
    { values: TemplateValues; date: string; source: boolean; extension?: boolean }[]
  >;
  rows: TemplateFormulaRow[];
  includesExtensions: (scope: TemplateFormulaScope, key: string) => boolean;
  read: (scope: TemplateFormulaScope, index: number, key: string) => string | number | null;
  skipCustom: (index: number) => boolean;
  monthInputs: TemplateValues;
};
export type CalculationCapture = {
  request: CalculationFileDto;
  keywords: AttendanceKeyword[];
  salary: boolean;
  capture: (trace: CalculationTrace, timezone: string) => void;
};

// The system board spans the calendar month and has no saved template.
// It still goes through the same employee access predicate as the grid.
export function systemBoard(employeeId: string): AttendanceTemplate {
  const start = new Date("1900-01-01");
  return {
    id: "system",
    name: "Bảng chấm công",
    active: true,
    fromDay: 1,
    toDay: 31,
    endNextMonth: false,
    effectiveFrom: start,
    effectiveTo: null,
    subjectMode: "list",
    matchMode: "and",
    employeeIds: [employeeId],
    departmentIds: [],
    positionIds: [],
    jobTitleIds: [],
    viewerIds: [],
    displayColumns: ["dates", "workplace"],
    viewerRules: [],
    includeSecondary: false,
    calculationFrom: null,
    literalCells: true,
    formulaRows: [],
    standardRules: [],
    criteriaGroups: [],
    customFilters: false,
    hrFilters: false,
    splitMode: "none",
    splitModes: [],
    roundingStep: 0,
    displayMode: "default",
    overtimeDailyLimit: "default",
    overtimeAnnualLimit: null,
    reportNote: "",
    mealShiftFormula: "0",
    mealOvertimeFormula: "0",
    description: "",
    createdById: "",
    createdAt: start,
    updatedAt: start,
  };
}
