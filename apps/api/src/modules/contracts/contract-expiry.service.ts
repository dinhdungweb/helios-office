import { Injectable, Logger } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { Transform } from "class-transformer";
import { IsInt, IsOptional, Max, Min } from "class-validator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { companyDay } from "../approvals/engine/company-day";
import type { AuthenticatedUser } from "../auth/auth.types";
import { NotificationsService } from "../notifications/notifications.service";
import { CONTRACT_VIEW_KEYS } from "./contracts.service";

export const CONTRACT_EXPIRY_MILESTONES = [30, 15, 7] as const;
const DAY_MS = 86_400_000;
const MANAGE = ["permission.hrm-contracts.manage"] as const;

export class ExpiringContractsQueryDto {
  @IsOptional() @Transform(({ value }) => typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value)
  @IsInt() @Min(1) @Max(90)
  days = 30;
}

const select = {
  id: true, code: true, type: true, endDate: true,
  contractType: { select: { name: true } },
  employee: { select: { id: true, fullName: true, departmentId: true, department: { select: { name: true } }, manager: { select: { userAccount: { select: { id: true, accountStatus: true } } } } } }
} satisfies Prisma.ContractSelect;

const currentContracts = (today: Date) => ({ status: "active", startDate: { lt: new Date(today.getTime() + DAY_MS) } });
const dayCount = (today: Date, end: Date) => Math.floor((end.getTime() - today.getTime()) / DAY_MS);
const iso = (day: Date) => day.toISOString().slice(0, 10);

@Injectable()
export class ContractExpiryService {
  private readonly logger = new Logger(ContractExpiryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly notifications: NotificationsService
  ) {}

  async list(user: AuthenticatedUser, days: number, now = new Date()) {
    const today = companyDay(now);
    const until = new Date(today.getTime() + (days + 1) * DAY_MS);
    const scope = await this.scopes.resolve(user, CONTRACT_VIEW_KEYS);
    const rows = await this.prisma.contract.findMany({
      where: { ...currentContracts(today), endDate: { gte: today, lt: until }, ...this.scopes.viaEmployee(scope) },
      select,
      orderBy: [{ endDate: "asc" }, { id: "asc" }]
    });
    return rows.map((row) => ({
      id: row.id, code: row.code, type: row.contractType?.name ?? row.type, endDate: iso(row.endDate!),
      daysRemaining: dayCount(today, row.endDate!),
      employee: { id: row.employee.id, fullName: row.employee.fullName, department: row.employee.department.name }
    }));
  }

  async sendDue(now = new Date()) {
    const today = companyDay(now);
    const rows = await this.prisma.contract.findMany({
      where: {
        ...currentContracts(today),
        OR: CONTRACT_EXPIRY_MILESTONES.map((days) => ({
          endDate: { gte: new Date(today.getTime() + days * DAY_MS), lt: new Date(today.getTime() + (days + 1) * DAY_MS) }
        }))
      },
      select
    });
    if (!rows.length) return 0;

    const accounts = await this.prisma.userAccount.findMany({
      where: { accountStatus: "active", OR: [{ permissionGroupId: { not: null } }, { customPermissionsEnabled: true }] },
      select: { id: true, adminRole: true, accountStatus: true, displayName: true, email: true, employee: { select: { id: true } } }
    });
    const hr = (await Promise.all(accounts.map(async ({ employee, ...account }) => {
      if (!(await this.scopes.grantsFor(account.id, MANAGE)).length) return null;
      const scope = await this.scopes.resolve({
        sub: account.id, claims: {}, roles: [],
        account: { ...account, employeeId: employee?.id ?? null, effectivePermissionKeys: [...MANAGE] }
      }, MANAGE);
      return { accountId: account.id, scope };
    }))).filter((item) => item !== null);

    let sent = 0;
    for (const row of rows) {
      const daysBefore = dayCount(today, row.endDate!);
      const endDate = new Date(`${iso(row.endDate!)}T00:00:00.000Z`);
      const key = { contractId: row.id, endDate, daysBefore };
      if (await this.prisma.contractExpiryReminder.findUnique({ where: { contractId_endDate_daysBefore: key } })) continue;
      const recipients = new Set(hr.filter(({ scope }) =>
        scope.level === "company" || scope.employeeIds.includes(row.employee.id) || scope.departmentIds.includes(row.employee.departmentId)
      ).map((item) => item.accountId));
      const manager = row.employee.manager?.userAccount;
      const managerOnly = manager?.accountStatus === "active" && !recipients.has(manager.id) ? manager.id : null;
      if (!recipients.size && !managerOnly) continue;

      const jobId = `contract-expiring-${row.id}-${iso(endDate)}-${daysBefore}`;
      const reminder = {
        event: "contract.expiring",
        title: row.code ? `Hợp đồng ${row.code} sắp hết hạn` : "Hợp đồng sắp hết hạn",
        body: `${row.employee.fullName} · Còn ${daysBefore} ngày (đến ${iso(endDate).split("-").reverse().join("/")}).`,
        data: { contractId: row.id, endDate: iso(endDate), daysBefore }
      };
      try {
        if (recipients.size) {
          await this.notifications.notify({
            ...reminder, recipients: { accountIds: [...recipients] },
            link: `/apps/personnel-contract-contract/view?ID=${encodeURIComponent(row.id)}`
          }, { jobId });
        }
        if (managerOnly) {
          await this.notifications.notify({ ...reminder, recipients: { accountIds: [managerOnly] } }, { jobId: `${jobId}-manager` });
        }
        await this.prisma.contractExpiryReminder.createMany({ data: [key], skipDuplicates: true });
        sent++;
      } catch (error) {
        this.logger.warn(`Không gửi được cảnh báo hợp đồng ${row.id}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return sent;
  }
}
