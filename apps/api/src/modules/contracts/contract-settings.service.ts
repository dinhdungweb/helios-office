import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { IsBoolean, IsDateString, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { PrismaService } from "../../common/prisma/prisma.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { companyDay } from "../approvals/engine/company-day";
import { contractNumber, formatContractNumber } from "./contract-number";
import { contractPolicyId, lockContractSettings, readContractSettings } from "./contract-settings";

export const policyPermissions = ["permission.hrm-contracts.manage", "employees.department.manage"];

export class ContractSettingsDto {
  @IsString() @MaxLength(160) pattern!: string;
  @IsInt() @Min(0) @Max(2147483646) counter!: number;
  @IsBoolean() allowCodeEdit!: boolean;
  @IsBoolean() requireApproval!: boolean;
  @IsBoolean() allowSalaryView!: boolean;
  @IsBoolean() excludeExpiredSalary!: boolean;
  @ValidateIf((_, value) => value !== null) @IsDateString() updatedAt!: string | null;
}

export class ContractPreviewDto {
  @IsOptional() @IsString() @MaxLength(128) employeeId?: string;
  @IsOptional() @IsString() @MaxLength(128) contractTypeId?: string;
  @ValidateIf((_, value) => !!value) @IsDateString({ strict: true }) startDate?: string;
}

const labels = {
  pattern: "Cấu trúc mã", counter: "Bộ đếm tự tăng bắt đầu từ", allowCodeEdit: "Cho phép chỉnh sửa",
  requireApproval: "Áp dụng quy trình duyệt vào hợp đồng",
  allowSalaryView: "Quyền được xem thông tin lương trong hợp đồng",
  excludeExpiredSalary: "Không lấy thông tin lương, phụ cấp từ hợp đồng/phụ lục đã hết hiệu lực hoặc thanh lý"
};

@Injectable()
export class ContractSettingsService {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService) {}

  private async manager(user: AuthenticatedUser) {
    const account = user.account;
    if (!account || (account.adminRole !== "system_admin" &&
      !(await this.scopes.grantsFor(account.id, policyPermissions)).some(g => g.scope === "company"))) {
      throw new ForbiddenException("Cần quyền quản lý hợp đồng toàn công ty để cấu hình.");
    }
    return account;
  }

  async options() {
    const { allowCodeEdit, requireApproval } = await readContractSettings(this.prisma);
    return { allowCodeEdit, requireApproval };
  }

  async preview(user: AuthenticatedUser, query: ContractPreviewDto) {
    const { employeeId, contractTypeId } = query;
    if (employeeId) {
      const scope = await this.scopes.resolve(user, policyPermissions);
      if (!await this.prisma.employee.findFirst({ where: { AND: [{ id: employeeId }, this.scopes.employeeWhere(scope)] }, select: { id: true } })) {
        throw new NotFoundException("Không tìm thấy nhân sự.");
      }
    }
    const type = contractTypeId ? await this.prisma.contractType.findUnique({ where: { id: contractTypeId } }) : null;
    const settings = await readContractSettings(this.prisma);
    const code = await contractNumber(this.prisma, settings, {
      actorId: user.account?.employeeId ?? null, employeeId, type,
      startDate: (query.startDate || companyDay().toISOString()).slice(0, 10)
    }, true);
    return { code, pattern: settings.pattern };
  }

  async get(user: AuthenticatedUser) {
    await this.manager(user);
    return readContractSettings(this.prisma);
  }

  async save(user: AuthenticatedUser, input: ContractSettingsDto) {
    const actor = await this.manager(user);
    const { updatedAt, ...data } = input;
    data.pattern = data.pattern.trim();
    formatContractNumber(data.pattern);
    return this.prisma.$transaction(async tx => {
      const current = await lockContractSettings(tx);
      if ((current.updatedAt?.toISOString() ?? null) !== updatedAt) {
        throw new ConflictException("Cài đặt hoặc bộ đếm mã đã thay đổi. Vui lòng tải lại trang.");
      }
      const changes = (Object.keys(labels) as (keyof typeof labels)[]).filter(k => current[k] !== data[k]).map(k => labels[k]);
      if (current.updatedAt && !changes.length) return current;
      const saved = await tx.contractPolicy.upsert({
        where: { id: contractPolicyId }, create: { id: contractPolicyId, ...data }, update: data
      });
      await tx.auditLog.create({ data: {
        actorId: actor.employeeId, actorAccountId: actor.id, entityType: "ContractPolicy", entityId: contractPolicyId,
        action: current.updatedAt ? "contract.settings.update" : "contract.settings.create",
        beforeValue: { ...current, updatedAt: current.updatedAt?.toISOString() ?? null }, afterValue: { ...data, changes }
      } });
      return { ...data, updatedAt: saved.updatedAt };
    });
  }

  async history(user: AuthenticatedUser) {
    await this.manager(user);
    const rows = await this.prisma.auditLog.findMany({
      where: { entityType: "ContractPolicy", entityId: contractPolicyId, source: "domain" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, action: true, createdAt: true, afterValue: true, actorAccount: { select: { displayName: true } }, employee: { select: { fullName: true } } }
    });
    return { items: rows.map(row => ({
      id: row.id, actor: row.employee?.fullName ?? row.actorAccount?.displayName ?? "Hệ thống", createdAt: row.createdAt,
      action: row.action.endsWith(".create") ? "create" : "update", changes: (row.afterValue as { changes?: string[] } | null)?.changes ?? []
    })) };
  }
}
