import { BadRequestException, ConflictException, ForbiddenException, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";

const select = { id: true, name: true } as const;

@Injectable()
export class CertificateIssuersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly audit: AuditService
  ) {}

  // Same company-wide grant as the certificate type catalog. Reading a
  // global picker never queries individual employees or their certificates.
  private async canManage({ account }: AuthenticatedUser) {
    if (!account) return false;
    return account.adminRole === "system_admin" ||
      (await this.scopes.grantsFor(account.id, EMPLOYEE_MANAGE_KEYS)).some(grant => grant.scope === "company");
  }

  async list(user: AuthenticatedUser) {
    const [items, canManage] = await Promise.all([
      this.prisma.employeeCertificateIssuer.findMany({ select, orderBy: [{ name: "asc" }, { id: "asc" }] }),
      this.canManage(user)
    ]);
    return { items, canManage };
  }

  async create(user: AuthenticatedUser, raw: string) {
    const { account } = user;
    if (!account || !await this.canManage(user)) {
      throw new ForbiddenException("Cần quyền quản lý hồ sơ toàn công ty để thêm đơn vị ban hành.");
    }
    const name = typeof raw === "string" ? raw.normalize("NFC").trim().replace(/\s+/gu, " ") : "";
    if (!name || name.includes("\0") || [...name].length > 200) {
      throw new BadRequestException("Nhập tên đơn vị ban hành từ 1 đến 200 ký tự.");
    }
    const nameKey = name.toLocaleLowerCase("vi-VN");
    return this.prisma.$transaction(async tx => {
      // The unique key also handles two editors creating the same issuer at once.
      const issuer = await tx.employeeCertificateIssuer.create({
        data: { name, nameKey, createdById: account.id }, select
      }).catch((error: unknown) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new ConflictException("Tên đơn vị ban hành đã có.");
        }
        throw error;
      });
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(), actorId: account.employeeId,
          action: "employee_certificate_issuer.create", entityType: "EmployeeCertificateIssuer",
          entityId: issuer.id, afterValue: { name: issuer.name }
        }
      });
      return issuer;
    });
  }
}
