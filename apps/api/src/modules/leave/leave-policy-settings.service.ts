import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { addDays, localDate } from "../attendance/engine/zoned-time";
import { parseLeavePolicyConfiguration } from "./leave-policy-validation";
import { policyAdvance, policyFor } from "./leave-policy-engine";
import type {
  LeavePolicyView,
  LeavePolicyOptions,
  PolicyPerson,
} from "./leave-policy.types";

type Client = PrismaService | Prisma.TransactionClient;
const date = (v: Date) => localDate(v.getTime(), "Asia/Ho_Chi_Minh");
const today = () => date(new Date());
// Use continuous calendar intervals, not the envelope of a multi-range
// request. Only older requests without ranges need the stored envelope.
function continuousLeaveRanges(input: unknown) {
  const valid = (value: unknown): value is string =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
  const ranges: { from: string; to: string }[] = [];
  if (!Array.isArray(input)) return ranges;
  const ordered = input.flatMap(row =>
    valid(row?.fromDate) && valid(row?.toDate) && row.fromDate <= row.toDate
      ? [{ from: row.fromDate as string, to: row.toDate as string }] : []
  ).sort((a, b) => a.from.localeCompare(b.from));
  for (const range of ordered) {
    const previous = ranges.at(-1);
    if (!previous || range.from > addDays(previous.to, 1)) ranges.push(range);
    else if (range.to > previous.to) previous.to = range.to;
  }
  return ranges;
}

export const LEAVE_POLICY_PERMISSION = "permission.leave.manage";
@Injectable()
export class LeavePolicySettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scopes: DataScopeService,
  ) {}
  async requireManager(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user, [LEAVE_POLICY_PERMISSION]);
    if (scope.level !== "company")
      throw new ForbiddenException(
        "Cài đặt phép toàn doanh nghiệp yêu cầu quyền quản lý phép trong phạm vi công ty.",
      );
  }
  async configuration(tx: Client = this.prisma): Promise<LeavePolicyView> {
    const row = await tx.leavePolicySettings.findUnique({
      where: { id: "default" },
    });
    return row
      ? {
          ...parseLeavePolicyConfiguration({
            monthlyStartDay: row.monthlyStartDay,
            policies: row.policies,
          }),
          revision: row.revision,
        }
      : { monthlyStartDay: 1, policies: [], revision: 0 };
  }
  async get(user: AuthenticatedUser) {
    await this.requireManager(user);
    return this.configuration();
  }
  async options(user: AuthenticatedUser): Promise<LeavePolicyOptions> {
    await this.requireManager(user);
    const [
      departments,
      positions,
      titles,
      levels,
      employees,
      contracts,
      reasons,
    ] = await Promise.all([
      this.prisma.department.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      this.prisma.jobPosition.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      this.prisma.jobTitle.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      this.prisma.jobLevel.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      this.prisma.employee.findMany({
        select: { id: true, code: true, fullName: true },
        orderBy: { fullName: "asc" },
        take: 10000,
      }),
      this.prisma.contractType.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      this.prisma.leaveType.findMany({
        where: { status: "active" },
        select: { code: true, name: true },
        orderBy: { sortOrder: "asc" },
      }),
    ]);
    const pairs = (rows: { id: string; name: string }[]) =>
      rows.map((r) => ({ value: r.id, label: r.name }));
    return {
      departments: pairs(departments),
      positions: pairs(positions),
      titles: pairs(titles),
      levels: pairs(levels),
      employees: employees.map((e) => ({
        value: e.id,
        label: `${e.fullName} (${e.code})`,
      })),
      contracts: pairs(contracts),
      reasons: reasons.map((r) => ({ value: r.code, label: r.name })),
    };
  }
  async save(user: AuthenticatedUser, input: unknown) {
    await this.requireManager(user);
    const config = parseLeavePolicyConfiguration(input);
    // Older single-month settings must remain readable by the accrual worker.
    const invalid = config.policies.findIndex((p) => p.to === p.from);
    if (invalid >= 0)
      throw new BadRequestException(
        `Cài đặt ${invalid + 1}: Tháng bắt đầu phải nhỏ hơn tháng kết thúc.`,
      );
    const expected = (input as { revision?: unknown }).revision;
    if (
      typeof expected !== "number" ||
      !Number.isInteger(expected) ||
      expected < 0
    )
      throw new BadRequestException("Phiên bản cài đặt không hợp lệ.");
    const options = await this.options(user);
    for (const p of config.policies) {
      for (const [field, key] of [
        ["departments", "departments"],
        ["positions", "positions"],
        ["titles", "titles"],
        ["levels", "levels"],
        ["employees", "employees"],
        ["contractTypes", "contracts"],
        ["advanceContracts", "contracts"],
        ["deductionReasons", "reasons"],
      ] as const)
        if (p[field].some((id) => !options[key].some((o) => o.value === id)))
          throw new BadRequestException(
            "Đối tượng, hợp đồng hoặc lý do nghỉ đã thay đổi. Tải lại cài đặt.",
          );
      for (const source of [p.startSource, p.senioritySource])
        if (
          source.startsWith("contract:") &&
          !options.contracts.some((c) => c.value === source.slice(9))
        )
          throw new BadRequestException(
            "Loại hợp đồng dùng làm mốc không tồn tại.",
          );
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw(
        Prisma.sql`SELECT pg_advisory_xact_lock(hashtext('leave-policy-settings'))`,
      );
      const before = await this.configuration(tx);
      if (before.revision !== expected)
        throw new ConflictException(
          "Cài đặt đã được người khác cập nhật. Tải lại trang trước khi lưu.",
        );
      const row = await tx.leavePolicySettings.upsert({
        where: { id: "default" },
        create: {
          id: "default",
          ...config,
          policies: config.policies as unknown as Prisma.InputJsonValue,
          revision: 1,
        },
        update: {
          ...config,
          policies: config.policies as unknown as Prisma.InputJsonValue,
          revision: { increment: 1 },
        },
      });
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorAccountId: user.account!.id,
          actorId: user.account?.employeeId ?? undefined,
          action: "leave_policy.update",
          entityType: "LeavePolicySettings",
          entityId: "default",
          beforeValue: before as unknown as Prisma.InputJsonValue,
          afterValue: {
            ...config,
            revision: row.revision,
          } as unknown as Prisma.InputJsonValue,
        },
      });
      return { ...config, revision: row.revision };
    });
  }
  async person(
    employeeId: string,
    year: number,
    tx: Client = this.prisma,
  ): Promise<PolicyPerson> {
    const employee = await tx.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        startDate: true,
        officialStartDate: true,
        endDate: true,
        departmentId: true,
        positionId: true,
        jobTitleId: true,
        jobTitle: { select: { levelId: true } },
        contracts: {
          where: { status: { notIn: ["draft", "cancelled"] } },
          select: {
            type: true,
            contractTypeId: true,
            startDate: true,
            endDate: true,
            terminatedAt: true,
            contractType: { select: { isProbation: true } },
          },
        },
        employmentEvents: {
          where: { cancelledAt: null },
          orderBy: [{ startsOn: "asc" }, { createdAt: "asc" }, { id: "asc" }],
          select: { status: true, startsOn: true, endsOn: true },
        },
        workHistory: {
          where: { kind: { in: ["hire", "termination"] } },
          select: { effectiveDate: true, kind: true },
        },
        terminations: {
          where: { cancelledAt: null },
          orderBy: { lastWorkingDate: "desc" },
          select: { lastWorkingDate: true },
          take: 1,
        },
      },
    });
    if (!employee) throw new NotFoundException("Không tìm thấy nhân sự.");
    const from = `${year - 1}-01-01`,
      to = `${year + 1}-12-31`;
    const [requests, attendance, departments] = await Promise.all([
      tx.request.findMany({
        where: {
          requesterId: employeeId,
          type: "leave",
          status: "approved",
          fromDate: { lte: new Date(`${to}T00:00:00Z`) },
          toDate: { gte: new Date(`${from}T00:00:00Z`) },
        },
        select: { payload: true, fromDate: true, toDate: true, subType: true },
      }),
      tx.attendanceDay.findMany({
        where: {
          employeeId,
          workDate: {
            gte: new Date(`${from}T00:00:00Z`),
            lte: new Date(`${to}T00:00:00Z`),
          },
        },
        select: {
          workDate: true,
          workedMinutes: true,
          workUnits: true,
          paidLeaveUnits: true,
        },
      }),
      tx.department.findMany({ select: { id: true, parentId: true } }),
    ]);
    const departmentIds: string[] = [];
    let id: string | null = employee.departmentId;
    while (id && !departmentIds.includes(id)) {
      departmentIds.push(id);
      id = departments.find((d) => d.id === id)?.parentId ?? null;
    }
    const leaves = requests.flatMap((r) => {
      const p = (r.payload ?? {}) as {
        days?: { date?: unknown; units?: unknown }[];
        ranges?: unknown;
        paid?: unknown;
        deductsBalance?: unknown;
        leaveTypeCode?: unknown;
        leaveTypeName?: unknown;
      };
      const ranges = continuousLeaveRanges(p.ranges);
      return (Array.isArray(p.days) ? p.days : []).flatMap((d) => {
        const day = d.date;
        if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
            typeof d.units !== "number" || !Number.isFinite(d.units) || d.units <= 0) return [];
        const period = ranges.find(range => range.from <= day && day <= range.to);
        return [{
          date: day, units: d.units,
          code: typeof p.leaveTypeCode === "string" ? p.leaveTypeCode : (r.subType ?? ""),
          paid: p.paid === true, deductsBalance: p.deductsBalance === true,
          from: period?.from ?? (!ranges.length && r.fromDate ? date(r.fromDate) : day),
          to: period?.to ?? (!ranges.length && r.toDate ? date(r.toDate) : day),
          maternity: /maternity|thai sản/i.test(`${p.leaveTypeCode ?? ""} ${p.leaveTypeName ?? ""}`),
        }];
      });
    });
    // A later HR status supersedes even an open or longer planned absence.
    // Fetch every status so an early return also ends the exclusion.
    const events = employee.employmentEvents;
    const currentDay = today();
    const returns = [
      date(employee.startDate),
      ...events.filter(e => e.status === "WORKING").map(e => date(e.startsOn)),
      ...employee.workHistory.filter(h => h.kind === "hire").map(h => date(h.effectiveDate)),
    ].filter(day => day <= currentDay);
    const latestStart = returns.sort().at(-1) ?? date(employee.startDate);
    const suspensions = events.flatMap((event, index) => {
      if (event.status !== "LEAVING" && event.status !== "LEAVE_UNPAID") return [];
      const next = events[index + 1]?.startsOn;
      const last = next && (!event.endsOn || next <= event.endsOn)
        ? new Date(next.getTime() - 86400000)
        : event.endsOn;
      if (last && last < event.startsOn) return [];
      return [{
        from: date(event.startsOn), to: last ? date(last) : null,
        maternity: event.status === "LEAVING",
      }];
    });
    return {
      id: employee.id,
      start: date(employee.startDate),
      official: employee.officialStartDate
        ? date(employee.officialStartDate)
        : null,
      end: employee.endDate ? date(employee.endDate) : null,
      departmentIds,
      positionId: employee.positionId,
      titleId: employee.jobTitleId,
      levelId: employee.jobTitle?.levelId ?? null,
      contracts: employee.contracts.map((c) => ({
        type: c.type,
        typeId: c.contractTypeId,
        start: date(c.startDate),
        end: c.terminatedAt
          ? date(c.terminatedAt)
          : c.endDate
            ? date(c.endDate)
            : null,
        probation: c.contractType?.isProbation ?? false,
      })),
      leaves,
      suspensions,
      attendance: attendance.map((a) => ({
        date: date(a.workDate),
        worked: a.workedMinutes,
        units: Number(a.workUnits),
        paidLeave: Number(a.paidLeaveUnits),
      })),
      employment: employee.workHistory.map((h) => ({
        date: date(h.effectiveDate),
        kind: h.kind,
      })),
      hasTermination: !!employee.endDate ||
        employee.terminations.some(row => date(row.lastWorkingDate) >= latestStart) ||
        events.some(event => event.status === "STOP_WORKING" && date(event.startsOn) >= latestStart) ||
        employee.workHistory.some(row => row.kind === "termination" && date(row.effectiveDate) >= latestStart),
    };
  }
  async advance(
    employeeId: string,
    year: number,
    requestDate?: string,
    tx: Client = this.prisma,
  ) {
    const config = await this.configuration(tx);
    if (!config.policies.length) return 0;
    const asOf = today();
    if (year !== Number(asOf.slice(0, 4))) return 0;
    const person = await this.person(employeeId, year, tx);
    if (!policyFor(config, person, asOf.slice(0, 7))) return 0;
    return policyAdvance(config, person, asOf, requestDate);
  }
}
