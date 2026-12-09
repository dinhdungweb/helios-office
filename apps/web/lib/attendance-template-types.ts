export type AttendanceTemplateInput = {
  name:string; active:boolean; fromDay:number; toDay:number; endNextMonth:boolean; effectiveFrom:string; effectiveTo:string|null;
  subjectMode:"list"|"criteria"; matchMode:"and"|"or"; employeeIds:string[]; departmentIds:string[]; positionIds:string[]; jobTitleIds:string[]; viewerIds:string[]; mealShiftFormula:string;mealOvertimeFormula:string;description:string;
};
export type AttendanceTemplate = AttendanceTemplateInput & {id:string;createdById:string;createdAt:string;updatedAt:string;creatorName?:string};
export type TemplatePerson={id:string;code:string;fullName:string;department:{id:string;name:string};position:{id:string;name:string}|null;jobTitle:{id:string;name:string}|null};
export type TemplateList={items:AttendanceTemplate[];total:number;page:number;limit:number;pageCount:number;counts:{active:number;inactive:number;all:number}};
export type TemplateOptions={scope:string;people:TemplatePerson[]};
export type TemplateReport={template:AttendanceTemplate;from:string;to:string;today:string;dates:string[];items:{employee:TemplatePerson;cells:{date:string;result:{status:string;workUnits:number;paidLeaveUnits:number;workedMinutes:number;overtimeMinutes:number;lateMinutes:number;earlyMinutes:number}|null;meal:{shift:number|null;overtime:number|null;total:number|null;issue:string|null}|null}[];totalUnits:number}[];page:number;limit:number;pageCount:number;total:number};
