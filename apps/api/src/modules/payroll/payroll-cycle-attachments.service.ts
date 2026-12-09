import { ForbiddenException, Injectable, type OnModuleInit } from "@nestjs/common";
import type { StoredFile } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { FileAccessPolicy, FileOwner } from "../../common/files/file-access-policy";
import { FilesService } from "../../common/files/files.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { TwoFactorGateService } from "../auth/two-factor-gate.service";
import { coversPayrollCycle } from "./payroll-cycle-scope";
import { payrollViewerPolicy } from "./payroll-viewer-policy";

const manage = ["permission.payroll.manage"];
const read = ["permission.payroll.view", ...manage];

@Injectable()
export class PayrollCycleAttachmentsService implements FileAccessPolicy, OnModuleInit {
  readonly purpose = "payroll_cycle_attachment";

  constructor(
    private readonly files: FilesService,
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly secondFactor: TwoFactorGateService,
    private readonly audit: AuditService
  ) {}

  onModuleInit() {
    this.files.registerPolicy(this);
  }

  async canUpload(user: AuthenticatedUser, owner: FileOwner) {
    return owner.ownerType === "PayrollCycle" && this.canAccess(user, owner.ownerId, manage);
  }

  async canRead(user: AuthenticatedUser, file: StoredFile) {
    if (file.ownerType !== "PayrollCycle" || !file.ownerId || !(await this.canAccess(user, file.ownerId, read))) return false;
    await this.auditFile(user, file.ownerId, "access", file.id);
    return true;
  }

  async canDelete() {
    return false;
  }

  async list(user: AuthenticatedUser, id: string) {
    if (!(await this.canAccess(user, id, read))) throw new ForbiddenException("Cần quyền xem toàn bộ bảng lương để mở tài liệu của kỳ.");
    return this.prisma.storedFile.findMany({
      where: { purpose: this.purpose, ownerType: "PayrollCycle", ownerId: id, status: "ready" },
      select: { id: true, fileName: true, size: true, createdAt: true },
      orderBy: { createdAt: "desc" }
    });
  }

  async upload(user: AuthenticatedUser, id: string, file: Express.Multer.File) {
    const uploaded = await this.files.uploadDirect(user, this.purpose, id, file);
    await this.auditFile(user, id, "add", uploaded.id);
    return { id: uploaded.id, fileName: uploaded.fileName, size: uploaded.size, createdAt: uploaded.createdAt };
  }

  private async canAccess(user: AuthenticatedUser, id: string, keys: string[]) {
    const account = user.account;
    if (!account || account.accountStatus !== "active" ||
      (account.adminRole !== "system_admin" && !keys.some((key) => account.effectivePermissionKeys.includes(key)))) return false;

    await this.secondFactor.check(user, { allowPending: false, stepUp: "payroll" });
    const scope = await this.scopes.resolve(user, keys);
    if (!await coversPayrollCycle(this.prisma, id, scope, this.scopes)) return false;
    const cycle = await this.prisma.payrollCycle.findFirst({ where: { id, deletedAt: null }, select: { configuration: true, updatedAt: true } });
    if (!cycle) return false;
    const policy = await payrollViewerPolicy(this.prisma, user, [cycle.configuration]);
    const employee = policy(cycle.configuration);
    if (!employee) return true;
    return Boolean(await this.prisma.payrollCycle.findFirst({ where: { id, deletedAt: null, updatedAt: cycle.updatedAt,
      OR: [{ members: { some: {} } }, { items: { some: {} } }],
      members: { every: { employee } }, items: { every: { employee } } }, select: { id: true } }));
  }

  private auditFile(user: AuthenticatedUser, id: string, action: "add" | "access", fileId: string) {
    return this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: user.account?.employeeId, actorAccountId: user.account?.id,
        action: `payroll_cycle.attachment.${action}`, entityType: "PayrollCycle", entityId: id,
        afterValue: { fileId }
      }
    });
  }
}
