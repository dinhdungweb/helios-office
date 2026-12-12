import type {TemplateFilterField} from "./attendance-template-filters";
export type TemplateCondition={field:TemplateFilterField|"customField";operator:string;ids:string[]};
export type TemplateConditionGroup={conditions:TemplateCondition[]};
export type TemplateReportSettings={splitMode?:string;splitModes?:string[];roundingStep?:number;displayMode?:string;overtimeDailyLimit?:string;overtimeAnnualLimit?:number|null;reportNote?:string};
export type TemplateViewerRule={employeeId:string;mode:"all"|"company"|"branch"|"department"};
export type TemplateFormulaRow={scope:"SHIFTS"|"DATES"|"OVERTIMES"|"MEETINGS"|"MISSIONS"|"CHECKINOUTS"|"MONTH";kind:"formula"|"column"|"constant";key:string;label:string;expression:string;result:"number"|"text";personal:boolean;company:boolean;description:string;displayLabel?:string};
export type TemplateStandardRule={mode:"cycle_sunday"|"cycle_weekend"|"cycle_half_saturday"|"cycle_sunday_adjustment"|"scheduled_shifts"|"cycle_rest_days"|"start_sunday"|"start_weekend"|"end_sunday"|"end_weekend"|"custom";expression:string;departmentIds:string[];positionIds:string[]};
export type AttendanceTemplateInput = TemplateReportSettings & {
  criteriaGroups?:TemplateConditionGroup[];
  standardRules?:TemplateStandardRule[];
  formulaRows?:TemplateFormulaRow[];
  displayColumns?:string[];viewerRules?:TemplateViewerRule[];includeSecondary?:boolean;calculationFrom?:string|null;name:string; active:boolean; fromDay:number; toDay:number; endNextMonth:boolean; effectiveFrom:string; effectiveTo:string|null;
  subjectMode:"list"|"criteria"; matchMode:"and"|"or"; employeeIds:string[]; departmentIds:string[]; positionIds:string[]; jobTitleIds:string[]; viewerIds:string[]; mealShiftFormula:string;mealOvertimeFormula:string;description:string;
};
export type AttendanceTemplate = AttendanceTemplateInput & {id:string;createdById:string;createdAt:string;updatedAt:string;creatorName?:string};
export type TemplatePerson={id:string;code:string;fullName:string;department:{id:string;name:string};position:{id:string;name:string}|null;jobTitle:{id:string;name:string}|null;filterValues?:Partial<Record<TemplateFilterField,string|string[]|null>>;filterLabels?:Partial<Record<TemplateFilterField,string|Record<string,string>|null>>};
export type TemplateList={items:AttendanceTemplate[];total:number;page:number;limit:number;pageCount:number;counts:{active:number;inactive:number;all:number}};
export type TemplateKeyword={key:string;label:string;scopes:readonly string[];defaults?:Partial<Record<string,string>>;calculated?:boolean};
export type TemplateCatalogs={minimumWageRegions?:{id:string;name:string}[];departments:{id:string;name:string}[];positions:{id:string;name:string}[];jobTitles:{id:string;name:string}[]};
export type TemplateCustomField={builtin?:boolean;placeholder?:string;ref:string;label:string;kind:"text"|"number"|"date"|"time"|"monthyear"|"catalog"|"unsupported";type:import("./employee-fields").EmployeeFieldType;multiple:boolean;active:boolean;options:import("./employee-fields").EmployeeFieldOption[];referenceType:import("./employee-fields").EmployeeFieldDefinition["objectType"]};
export type TemplateOptions={scope:string;people:TemplatePerson[];customFields?:TemplateCustomField[];catalogs?:TemplateCatalogs;columns?:Array<{key:string;label:string}>;formulaKeywords?:TemplateKeyword[];filterFields?:TemplateFilterField[]};
export type TemplatePeriod={lockedAt:string|null;requestsLockedAt:string|null};
export type TemplateReport={period?:TemplatePeriod;display?:string;template:AttendanceTemplate;formulaColumns?:Omit<TemplateFormulaRow,"expression"|"personal"|"company">[];from:string;to:string;today:string;dates:string[];items:{segment?:{from:string;to:string}|null;overtimeIssues?:string[];employee:TemplatePerson;departmentDetail?:string;company?:string|null;branch?:string|null;workplace?:string|null;departmentParent?:string;departmentFull?:string;aggregates?:Record<string,number|null>;mealTotals?:{shift:number|null;overtime:number|null;total:number|null};formulaValues?:Record<string,number|string|null>;formulaIssues?:string[];cells:{date:string;leave?:{code:string;name:string;paid:boolean;units:number;symbol:string}[];displayValue?:number|null;formulaValues?:Record<string,number|string|null>|null;result:{id?:string;holidayType?:string|null;status:string;workUnits:number;paidLeaveUnits:number;workedMinutes:number;overtimeMinutes:number;lateMinutes:number;earlyMinutes:number}|null;meal:{shift:number|null;overtime:number|null;total:number|null;issue:string|null}|null;mealCount?:{planned:number;shift:number;overtime:number;absent:boolean}|null}[];totalUnits:number|null}[];page:number;limit:number;pageCount:number;total:number;progress?:number};

export type TemplatePeople={items:TemplatePerson[];total:number;page:number;limit:number;pageCount:number;viewers:{id:string;fullName:string}[];references:{departments:{id:string;name:string}[];positions:{id:string;name:string}[]}};
