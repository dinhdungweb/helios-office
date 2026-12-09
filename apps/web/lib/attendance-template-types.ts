export type TemplateViewerRule={employeeId:string;mode:"all"|"company"|"branch"|"department"};
export type TemplateFormulaRow={scope:"SHIFTS"|"DATES"|"OVERTIMES"|"MONTH";kind:"formula"|"column"|"constant";key:string;label:string;expression:string;result:"number"|"text";personal:boolean;company:boolean;description:string;displayLabel?:string};
export type TemplateStandardRule={mode:"cycle_sunday"|"cycle_weekend"|"cycle_half_saturday"|"cycle_sunday_adjustment"|"scheduled_shifts"|"cycle_rest_days"|"start_sunday"|"start_weekend"|"end_sunday"|"end_weekend"|"custom";expression:string;departmentIds:string[];positionIds:string[]};
export type AttendanceTemplateInput = {
  standardRules?:TemplateStandardRule[];
  formulaRows?:TemplateFormulaRow[];
  displayColumns?:string[];viewerRules?:TemplateViewerRule[];includeSecondary?:boolean;calculationFrom?:string|null;name:string; active:boolean; fromDay:number; toDay:number; endNextMonth:boolean; effectiveFrom:string; effectiveTo:string|null;
  subjectMode:"list"|"criteria"; matchMode:"and"|"or"; employeeIds:string[]; departmentIds:string[]; positionIds:string[]; jobTitleIds:string[]; viewerIds:string[]; mealShiftFormula:string;mealOvertimeFormula:string;description:string;
};
export type AttendanceTemplate = AttendanceTemplateInput & {id:string;createdById:string;createdAt:string;updatedAt:string;creatorName?:string};
export type TemplatePerson={id:string;code:string;fullName:string;department:{id:string;name:string};position:{id:string;name:string}|null;jobTitle:{id:string;name:string}|null};
export type TemplateList={items:AttendanceTemplate[];total:number;page:number;limit:number;pageCount:number;counts:{active:number;inactive:number;all:number}};
export type TemplateOptions={scope:string;people:TemplatePerson[];columns?:Array<{key:string;label:string}>;formulaKeywords?:Array<{key:string;label:string;scopes:readonly string[]}>};
export type TemplateReport={template:AttendanceTemplate;formulaColumns?:Omit<TemplateFormulaRow,"expression"|"personal"|"company">[];from:string;to:string;today:string;dates:string[];items:{employee:TemplatePerson;departmentParent?:string;departmentFull?:string;aggregates?:Record<string,number|null>;mealTotals?:{shift:number|null;overtime:number|null;total:number|null};formulaValues?:Record<string,number|string|null>;formulaIssues?:string[];cells:{date:string;formulaValues?:Record<string,number|string|null>|null;result:{status:string;workUnits:number;paidLeaveUnits:number;workedMinutes:number;overtimeMinutes:number;lateMinutes:number;earlyMinutes:number}|null;meal:{shift:number|null;overtime:number|null;total:number|null;issue:string|null}|null}[];totalUnits:number|null}[];page:number;limit:number;pageCount:number;total:number};
