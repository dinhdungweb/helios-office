import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

export type TemplateSubjects = { subjectMode: string; matchMode: string; employeeIds: string[]; departmentIds: string[]; positionIds: string[]; jobTitleIds: string[] };
export type TemplateCycle = { fromDay: number; toDay: number; endNextMonth: boolean; effectiveFrom: Date; effectiveTo: Date | null };
const iso = (date: Date) => date.toISOString().slice(0,10);
const clamp = (year: number, month: number, day: number) => iso(new Date(Date.UTC(year, month, Math.min(day,new Date(Date.UTC(year,month+1,0)).getUTCDate()))));

export function attendanceTemplateBounds(month: string, cycle: TemplateCycle) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month < "1900-01" || month > "2199-12") throw new BadRequestException("Tháng không hợp lệ.");
  const [year, monthNumber] = month.split("-").map(Number);
  const rawFrom = clamp(year, monthNumber-1, cycle.fromDay);
  const rawTo = clamp(year, monthNumber-1 + Number(cycle.endNextMonth), cycle.toDay);
  const from = [rawFrom, iso(cycle.effectiveFrom)].sort()[1];
  const to = cycle.effectiveTo ? [rawTo, iso(cycle.effectiveTo)].sort()[0] : rawTo;
  if (from > to) throw new BadRequestException("Mẫu không áp dụng trong kỳ đã chọn.");
  return { from, to };
}

export function attendanceTemplateSubjects(subject: TemplateSubjects): Prisma.EmployeeWhereInput {
  if (subject.subjectMode === "list") return { id: { in: subject.employeeIds } };
  const filters: Prisma.EmployeeWhereInput[] = [];
  if (subject.departmentIds.length) filters.push({departmentId:{in:subject.departmentIds}});
  if (subject.positionIds.length) filters.push({positionId:{in:subject.positionIds}});
  if (subject.jobTitleIds.length) filters.push({jobTitleId:{in:subject.jobTitleIds}});
  return filters.length ? { [subject.matchMode === "or" ? "OR" : "AND"]: filters } : {};
}

export function attendanceTemplateSubjectsForPeriod(subject:TemplateSubjects&{includeSecondary?:boolean},from:string,to:string):Prisma.EmployeeWhereInput{
  const primary=attendanceTemplateSubjects(subject);
  if(!subject.includeSecondary||subject.subjectMode!=="criteria"||!subject.departmentIds.length)return primary;
  const secondary={payrollSecondaryAssignments:{some:{departmentId:{in:subject.departmentIds},startsOn:{lte:new Date(to)},OR:[{endsOn:null},{endsOn:{gte:new Date(from)}}]}}} satisfies Prisma.EmployeeWhereInput;
  return subject.matchMode==="or"?{OR:[primary,secondary]}:{AND:[{OR:[{departmentId:{in:subject.departmentIds}},secondary]},...(subject.positionIds.length?[{positionId:{in:subject.positionIds}}]:[]),...(subject.jobTitleIds.length?[{jobTitleId:{in:subject.jobTitleIds}}]:[])]};
}
