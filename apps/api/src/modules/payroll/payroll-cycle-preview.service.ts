import { contractPayPeriods } from "../contracts/contract-salary-periods";
import {payrollTemplateSource,payrollTemplateSourceDays,payrollTemplateSourceLockedAt,payrollTemplateSourceValues,payrollTemplateSourceSegments} from "./payroll-attendance-template-source";
import { PayrollAttendanceSourceService } from "./payroll-attendance-source.service";
import { datesBetween } from "../shifts/shift-resolver";
import { payrollAttendanceValues } from "./payroll-attendance-values";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { monthChunks } from "../attendance/attendance-recalc.service";
import { payrollStandardUnits } from "./payroll-standard-units";
import { localDate } from "../attendance/engine/zoned-time";
import { coversPayrollCycle } from "./payroll-cycle-scope";
import { payrollDependents, payrollEmployeeContext, usesDependents } from "./payroll-datasets";
import { PIECEWORK_AMOUNT, pieceworkTotals, usesPiecework } from "./payroll-piecework";
import type { AuthenticatedUser } from "../auth/auth.types";
import { SALARY_PII, SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import { RoleSalariesService } from "../salary-profiles/role-salaries.service";
import { rowAt } from "../salary-profiles/salary-timeline";
import type { PayrollCyclePreviewDto } from "./payroll-cycle-preview.dto";
import { PayrollDecimal, PayrollFormulaError } from "./payroll-expression";
import type { PayrollPreviewColumnDto, PayrollPreviewSegmentDto } from "./payroll-template-preview.dto";
import { NUMBER_DEPENDENT, payrollSystemKeys } from "./payroll-system-keys";
import { previewPayrollTemplate, type PayrollRowContext } from "./payroll-template-preview";

const payrollManage = "permission.payroll.manage";
const toDay = (date: Date) => date.toISOString().slice(0, 10);
const dbDate = (day: string) => new Date(`${day}T00:00:00.000Z`);

type AttendanceDay = { workDate: Date; workUnits: Prisma.Decimal; paidLeaveUnits: Prisma.Decimal; overtimeMinutes: number };
type SourceDay = AttendanceDay & { workedMinutes: number; status: string; holidayType: string | null };
type Segment = {
  from: string;
  to: string;
  profileId: string | null;
  systemValues: Record<string, string>;
};

function attendanceTotals(days: AttendanceDay[]) {
  return {
    CAL_WORKDAY: days.reduce((sum, day) => sum.plus(day.workUnits), new PayrollDecimal(0)).toFixed(),
    PAID_LEAVE_UNITS: days.reduce((sum, day) => sum.plus(day.paidLeaveUnits), new PayrollDecimal(0)).toFixed(),
    OVERTIME_MINUTES: String(days.reduce((sum, day) => sum + day.overtimeMinutes, 0))
  };
}

function importedInputs(input: PayrollCyclePreviewDto, segments: Segment[], needsImports: boolean) {
  const bySegment = input.importsBySegment;
  if (bySegment == null) {
    if (segments.length > 1 && needsImports) {
      throw new BadRequestException(`Nhập giá trị theo ngày bắt đầu từng giai đoạn: ${segments.map(({ from }) => from).join(", ")}.`);
    }
    return segments.map(() => input.importedValues ?? {});
  }
  if (input.importedValues != null) {
    throw new BadRequestException("Chỉ dùng một trong hai trường importedValues hoặc importsBySegment.");
  }
  const starts = new Set(segments.map(({ from }) => from));
  for (const [date, values] of Object.entries(bySegment)) {
    if (!starts.has(date) || !values || typeof values !== "object" || Array.isArray(values)) {
      throw new BadRequestException("Giá trị nhập theo giai đoạn phải là một nhóm số, với khóa là ngày bắt đầu giai đoạn.");
    }
  }
  return segments.map(({ from }) => Object.hasOwn(bySegment, from) ? bySegment[from] : {});
}

const MOBILE_SALARY = "SALARY_TYPE_LD";

@Injectable()
export class PayrollCyclePreviewService {
  constructor(
    private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly scopes: DataScopeService,
    private readonly salaries: SalaryProfilesService, private readonly pii: PiiCipherService,
    private readonly roles: RoleSalariesService, private readonly attendance: PayrollAttendanceSourceService
  ) {}

  refreshSource(user: AuthenticatedUser, id: string, employeeIds: string[]) {
    return this.attendance.refresh(user, id, employeeIds);
  }

  async preview(user: AuthenticatedUser, id: string, input: PayrollCyclePreviewDto) {
    await this.refreshSource(user, id, [input.employeeId.trim()]);
    return this.prisma.$transaction(async (tx) => {
      const source = await this.prepare(tx, user, id, input);
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId, actorAccountId: user.account?.id,
        action: "payroll_cycle.preview", entityType: "PayrollCycle", entityId: id,
        afterValue: { employeeId: source.employeeId, template: source.template, sources: source.sources,
          from: source.from, to: source.to, ...(source.salarySegments.some(segment => segment.profileId) && { salarySegments: source.salarySegments }) }
      } });
      return { cycleId: id, employeeId: source.employeeId, template: source.template, sources: source.sources,
        from: source.from, to: source.to, attendance: source.attendance, salarySegments: source.salarySegments, result: source.result };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  // Used by the writer inside its transaction, so the checked sources and stored inputs agree.
  async prepare(tx: Prisma.TransactionClient, user: AuthenticatedUser, id: string, input: PayrollCyclePreviewDto, lockSource = false, allowMissing = false) {
    const scope = await this.scopes.resolve(user, [payrollManage]);
      const cycle = await tx.payrollCycle.findUnique({
        where: { id, deletedAt: null },
        select: { status: true, periodStart: true, periodEnd: true, pinnedTemplate: true, application: true }
      });
      if (!cycle) throw new NotFoundException("Không tìm thấy kỳ lương.");
      if (cycle.status !== "draft" || !cycle.pinnedTemplate) {
        throw new ConflictException("Chỉ tính thử kỳ lương nháp đã gắn phiên bản mẫu.");
      }

      const employee = await tx.employee.findFirst({
        where: { AND: [{ id: input.employeeId.trim() }, this.scopes.employeeWhere(scope)] },
        select: { id: true, startDate: true, endDate: true, departmentId: true }
      });
      if (!employee) throw new NotFoundException("Không tìm thấy nhân sự trong phạm vi được phép.");

      const selectedSource=payrollTemplateSource(cycle.application);
      const start = selectedSource?.from??toDay(cycle.periodStart);
      const end = selectedSource?.to??toDay(cycle.periodEnd);
      if (lockSource&&!selectedSource) await tx.$queryRaw`SELECT "month" FROM "AttendancePeriod" WHERE "month" IN (${Prisma.join(monthChunks(start, end).map(chunk => chunk.from.slice(0, 7)))}) FOR SHARE`;
      const sources = selectedSource?[{month:selectedSource.month,lockedAt:payrollTemplateSourceLockedAt(selectedSource,employee.id),templateId:selectedSource.templateId,from:start,to:end}]:await this.sourceMonths(tx, start, end);
      const policy = await tx.attendancePolicy.findUnique({ where: { id: "default" }, select: { timezone: true, mobileSalaryFromMain: true, concurrentSalaryByDepartment: true, timesheetSplit: true } });
      if (!policy) throw new ConflictException("Chưa có chính sách chấm công.");
      const hired = localDate(employee.startDate.getTime(), policy.timezone);
      const left = employee.endDate ? localDate(employee.endDate.getTime(), policy.timezone) : end;
      const from = hired > start ? hired : start;
      const to = left < end ? left : end;
      if (from > to) throw new ConflictException("Nhân sự không có thời gian làm việc trong kỳ lương.");

      const days: SourceDay[] = selectedSource?payrollTemplateSourceDays(selectedSource,employee.id,from,to).map(day=>({...day,workDate:dbDate(day.date),workUnits:new Prisma.Decimal(day.workUnits),paidLeaveUnits:new Prisma.Decimal(day.paidLeaveUnits)})):await tx.attendanceDay.findMany({
        where: { employeeId: employee.id, workDate: { gte: dbDate(from), lte: dbDate(to) } },
        orderBy: { workDate: "asc" },
        select: { workDate: true, workUnits: true, paidLeaveUnits: true, overtimeMinutes: true, workedMinutes: true, status: true, holidayType: true }
      });
      const present = new Set(days.map(day => toDay(day.workDate)));
      const missing = datesBetween(from, to).filter(date => !present.has(date));
      const closed = new Set(sources.flatMap(({ month, lockedAt }) => lockedAt ? [month] : []));
      const lost = missing.filter(date => closed.has(date.slice(0, 7))).length;
      if (lost) throw new ConflictException(`Bảng công đã chốt còn thiếu ${lost} ngày của nhân sự trong khoảng ${from} đến ${to}.`);
      // Days an open month has no result for yet count as zero, like on 1Office.
      if (missing.length) {
        days.push(...missing.map(date => ({ workDate: dbDate(date), workUnits: new Prisma.Decimal(0), paidLeaveUnits: new Prisma.Decimal(0), overtimeMinutes: 0, workedMinutes: 0, status: "day_off", holidayType: null })));
        days.sort((a, b) => a.workDate.getTime() - b.workDate.getTime());
      }
      const columns = cycle.pinnedTemplate.columns as unknown as PayrollPreviewColumnDto[];
      const attendance = selectedSource?payrollTemplateSourceValues(selectedSource,employee.id,from,to,new Set(["CAL_WORKDAY","PAID_LEAVE_UNITS","OVERTIME_MINUTES"])):attendanceTotals(days);
      const manual = input.basicSalary != null || input.insuranceSalary != null;
      const requested = payrollSystemKeys(columns);
      const needsBasic = requested.has("SALARY_TYPE_CB");
      const needsInsurance = requested.has("INSURANCE_SALARY");
      // AT-54: SALARY_TYPE_LD = the basic salary when the policy says so, else the profile's mobile salary (0 when none).
      const needsMobile = requested.has(MOBILE_SALARY);
      const loadBasic = needsBasic || (needsMobile && policy.mobileSalaryFromMain);
      const useProfiles = !manual && (loadBasic || needsInsurance);
      const baseSegments = useProfiles
        ? await this.profileSegments(tx, user, employee.id, from, to, days, loadBasic, needsInsurance)
        : [{
          from, to, profileId: null, systemValues: {
            ...attendance,
            ...(input.basicSalary != null && { SALARY_TYPE_CB: input.basicSalary }),
            ...(input.insuranceSalary != null && { INSURANCE_SALARY: input.insuranceSalary })
          }
        }];
      const segments=selectedSource?payrollTemplateSourceSegments(selectedSource,employee.id,baseSegments).map(segment=>({...segment,systemValues:{...segment.systemValues}})):baseSegments;
      // AT-49: a cycle filtered to a department the employee only holds concurrently pays its concurrent salary.
      const cycleDepartments = (cycle.application as { departmentIds?: string[] } | null)?.departmentIds ?? [];
      if (needsBasic && useProfiles && policy.concurrentSalaryByDepartment && policy.timesheetSplit.includes("department_position") &&
        cycleDepartments.length && !cycleDepartments.includes(employee.departmentId)) {
        const held = await tx.payrollSecondaryAssignment.findMany({
          where: { employeeId: employee.id, departmentId: { in: cycleDepartments }, startsOn: { lte: dbDate(to) }, OR: [{ endsOn: null }, { endsOn: { gte: dbDate(from) } }] },
          select: { departmentId: true }
        });
        if (held.length) {
          for (const segment of segments) {
            segment.systemValues.SALARY_TYPE_CB = (await this.roles.concurrentSalaryAt(tx, employee.id, held.map((row) => row.departmentId), segment.to)).toString();
          }
        }
      }
      if (needsMobile) {
        if (!policy.mobileSalaryFromMain && !(await this.salaries.access(user, employee.id)).canView) {
          throw new ForbiddenException("Tài khoản cần quyền xem hồ sơ lương của nhân sự này để lấy lương lưu động.");
        }
        for (const segment of segments) {
          segment.systemValues[MOBILE_SALARY] = policy.mobileSalaryFromMain
            ? String(segment.systemValues.SALARY_TYPE_CB ?? "0")
            : (await this.roles.mobileSalaryAt(tx, employee.id, segment.to)).toString();
        }
      }
      const piecework = usesPiecework(columns) ? await pieceworkTotals(tx, id, employee.id, segments) : null;
      const dependents = usesDependents(columns) ? String(await payrollDependents(tx, employee.id, cycle)) : null;
      const imports = importedInputs(input, segments, columns.some(({ source }) => source === "import") && !(allowMissing && !Object.keys(input.importedValues ?? {}).length));
      const standardWorkdays = input.standardWorkdays ?? (!selectedSource&&requested.has("NUMBER_WORKDAY") ? await payrollStandardUnits(tx, employee.id, start, end) : undefined);
      const inputs = segments.map(({ from, to, systemValues }, index) => ({
        from, to,
        systemValues: { ...systemValues, ...payrollAttendanceValues(days.filter(day => toDay(day.workDate) >= from && toDay(day.workDate) <= to), requested), ...(selectedSource?payrollTemplateSourceValues(selectedSource,employee.id,from,to,requested):{}), ...(piecework && { [PIECEWORK_AMOUNT]: piecework[index] }), ...(dependents !== null && { [NUMBER_DEPENDENT]: dependents }), ...(standardWorkdays != null && { NUMBER_WORKDAY: standardWorkdays }) },
        importedValues: imports[index]
      }));
      const result = this.evaluate(columns, inputs, await payrollEmployeeContext(tx, this.pii, id, cycle.periodEnd, columns, employee.id,
        (cycleId) => coversPayrollCycle(tx, cycleId, scope, this.scopes)), allowMissing);
      const template = { id: cycle.pinnedTemplate.templateId, version: cycle.pinnedTemplate.number };
      const salarySegments = segments.map(({ from, to, profileId }) => ({ from, to, profileId }));
      return { cycleId: id, employeeId: employee.id, template, sources, from, to, attendance, salarySegments, inputs, result };
  }

  private async profileSegments(
    tx: Prisma.TransactionClient, user: AuthenticatedUser, employeeId: string,
    from: string, to: string, days: AttendanceDay[], needsBasic: boolean, needsInsurance: boolean
  ): Promise<Segment[]> {
    if (!(await this.salaries.access(user, employeeId)).canView) {
      throw new ForbiddenException("Tài khoản cần quyền xem hồ sơ lương của nhân sự này để lấy mức lương tự động.");
    }
    const profiles = await tx.salaryProfile.findMany({
      where: { employeeId, effectiveFrom: { lte: dbDate(to) }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: dbDate(from) } }] },
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true, employeeId: true, sourceType: true, sourceId: true, effectiveFrom: true, effectiveTo: true, insuranceSalary: needsInsurance,
        lines: needsBasic ? { where: { component: { kind: "salary" } }, select: { amount: true } } : false
      }
    });
    const rows = await contractPayPeriods(tx, profiles, dbDate(from));
    const timeline = rows.map((row) => ({
      id: row.id, effectiveFrom: toDay(row.effectiveFrom), effectiveTo: row.effectiveTo ? toDay(row.effectiveTo) : null, row
    }));
    const groups: Array<{ row: typeof rows[number]; days: AttendanceDay[] }> = [];
    for (const day of days) {
      const date = toDay(day.workDate);
      const profile = rowAt(timeline, date);
      if (!profile) throw new ConflictException(`Chưa có hồ sơ lương hiệu lực ngày ${date}.`);
      const last = groups.at(-1);
      if (last?.row.id === profile.id) last.days.push(day);
      else groups.push({ row: profile.row, days: [day] });
    }
    return groups.map(({ row, days }) => {
      const from = toDay(days[0].workDate);
      const to = toDay(days[days.length - 1].workDate);
      const systemValues: Record<string, string> = attendanceTotals(days);
      if (needsBasic) {
        if (!row.lines.length) throw new ConflictException(`Hồ sơ lương hiệu lực ngày ${from} chưa có lương cơ bản.`);
        systemValues.SALARY_TYPE_CB = row.lines.reduce(
          (total, line) => total + BigInt(this.pii.decryptAmount(line.amount, SALARY_PII.lineAmount)), BigInt(0)
        ).toString();
      }
      if (needsInsurance) {
        if (row.insuranceSalary === null) throw new ConflictException(`Hồ sơ lương hiệu lực ngày ${from} chưa có lương đóng bảo hiểm.`);
        systemValues.INSURANCE_SALARY = String(this.pii.decryptAmount(row.insuranceSalary, SALARY_PII.insuranceSalary));
      }
      return { from, to, profileId: row.id, systemValues };
    });
  }

  private async sourceMonths(tx: Prisma.TransactionClient, from: string, to: string) {
    const months = monthChunks(from, to).map((chunk) => chunk.from.slice(0, 7));
    const periods = await tx.attendancePeriod.findMany({
      where: { month: { in: months }, status: "locked", lockedAt: { not: null } },
      select: { month: true, lockedAt: true }, orderBy: { month: "asc" }
    });
    const locked = new Map(periods.map(({ month, lockedAt }) => [month, lockedAt!.toISOString()]));
    return months.map((month) => ({ month, lockedAt: locked.get(month) ?? null }));
  }

  private evaluate(columns: PayrollPreviewColumnDto[], segments: PayrollPreviewSegmentDto[], context: PayrollRowContext, allowMissing: boolean) {
    try {
      return previewPayrollTemplate({ columns, segments }, [], context, allowMissing ? [] : undefined);
    } catch (error) {
      if (!(error instanceof PayrollFormulaError)) throw error;
      throw new BadRequestException(error.message);
    }
  }
}
