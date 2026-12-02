import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { monthChunks } from "../attendance/attendance-recalc.service";
import { localDate } from "../attendance/engine/zoned-time";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { PayrollCyclePreviewDto } from "./payroll-cycle-preview.dto";
import { PayrollDecimal, PayrollFormulaError } from "./payroll-expression";
import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";
import { previewPayrollTemplate } from "./payroll-template-preview";

const payrollManage = "permission.payroll.manage";
const toDay = (date: Date) => date.toISOString().slice(0, 10);
const dbDate = (day: string) => new Date(`${day}T00:00:00.000Z`);

@Injectable()
export class PayrollCyclePreviewService {
  constructor(
    private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly scopes: DataScopeService
  ) {}

  async preview(user: AuthenticatedUser, id: string, input: PayrollCyclePreviewDto) {
    const scope = await this.scopes.resolve(user, [payrollManage]);
    return this.prisma.$transaction(async (tx) => {
      const cycle = await tx.payrollCycle.findUnique({
        where: { id },
        select: { status: true, periodStart: true, periodEnd: true, pinnedTemplate: true }
      });
      if (!cycle) throw new NotFoundException("Không tìm thấy kỳ lương.");
      if (cycle.status !== "draft" || !cycle.pinnedTemplate) {
        throw new ConflictException("Chỉ tính thử kỳ lương nháp đã gắn phiên bản mẫu.");
      }

      const employee = await tx.employee.findFirst({
        where: { AND: [{ id: input.employeeId.trim() }, this.scopes.employeeWhere(scope)] },
        select: { id: true, startDate: true, endDate: true }
      });
      if (!employee) throw new NotFoundException("Không tìm thấy nhân sự trong phạm vi được phép.");

      const start = toDay(cycle.periodStart);
      const end = toDay(cycle.periodEnd);
      const sources = await this.lockedMonths(tx, start, end);
      const policy = await tx.attendancePolicy.findUnique({ where: { id: "default" }, select: { timezone: true } });
      if (!policy) throw new ConflictException("Chưa có chính sách chấm công.");
      const hired = localDate(employee.startDate.getTime(), policy.timezone);
      const left = employee.endDate ? localDate(employee.endDate.getTime(), policy.timezone) : end;
      const from = hired > start ? hired : start;
      const to = left < end ? left : end;
      if (from > to) throw new ConflictException("Nhân sự không có thời gian làm việc trong kỳ lương.");

      const days = await tx.attendanceDay.findMany({
        where: { employeeId: employee.id, workDate: { gte: dbDate(from), lte: dbDate(to) } },
        select: { workUnits: true, paidLeaveUnits: true, overtimeMinutes: true }
      });
      const expected = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
      if (days.length !== expected) {
        throw new ConflictException(`Bảng công đã chốt còn thiếu ${expected - days.length} ngày của nhân sự trong khoảng ${from} đến ${to}.`);
      }
      const attendance = {
        CAL_WORKDAY: days.reduce((sum, day) => sum.plus(day.workUnits), new PayrollDecimal(0)).toFixed(),
        PAID_LEAVE_UNITS: days.reduce((sum, day) => sum.plus(day.paidLeaveUnits), new PayrollDecimal(0)).toFixed(),
        OVERTIME_MINUTES: String(days.reduce((sum, day) => sum + day.overtimeMinutes, 0))
      };
      const systemValues = {
        ...attendance,
        ...(input.standardWorkdays != null && { NUMBER_WORKDAY: input.standardWorkdays }),
        ...(input.basicSalary != null && { SALARY_TYPE_CB: input.basicSalary }),
        ...(input.insuranceSalary != null && { INSURANCE_SALARY: input.insuranceSalary })
      };
      const template = { id: cycle.pinnedTemplate.templateId, version: cycle.pinnedTemplate.number };
      const result = this.evaluate(
        cycle.pinnedTemplate.columns as unknown as PayrollPreviewColumnDto[], systemValues, input.importedValues ?? {}
      );
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorId: user.account?.employeeId, actorAccountId: user.account?.id,
          action: "payroll_cycle.preview", entityType: "PayrollCycle", entityId: id,
          afterValue: { employeeId: employee.id, template, sources, from, to }
        }
      });
      return { cycleId: id, employeeId: employee.id, template, sources, from, to, attendance, result };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  private async lockedMonths(tx: Prisma.TransactionClient, from: string, to: string) {
    const months = monthChunks(from, to).map((chunk) => chunk.from.slice(0, 7));
    const periods = await tx.attendancePeriod.findMany({
      where: { month: { in: months }, status: "locked", lockedAt: { not: null } },
      select: { month: true, lockedAt: true }, orderBy: { month: "asc" }
    });
    const locked = new Set(periods.map((period) => period.month));
    const missing = months.filter((month) => !locked.has(month));
    if (missing.length) throw new ConflictException(`Chưa chốt bảng công tháng ${missing.join(", ")}.`);
    return periods.map(({ month, lockedAt }) => ({ month, lockedAt: lockedAt!.toISOString() }));
  }

  private evaluate(columns: PayrollPreviewColumnDto[], systemValues: Record<string, string>, importedValues: Record<string, string>) {
    try {
      return previewPayrollTemplate({ columns, segments: [{ systemValues, importedValues }] });
    } catch (error) {
      if (!(error instanceof PayrollFormulaError)) throw error;
      throw new BadRequestException(error.message);
    }
  }
}
