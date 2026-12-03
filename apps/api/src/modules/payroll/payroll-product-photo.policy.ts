import { Injectable, type OnModuleInit } from "@nestjs/common";
import type { StoredFile } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { FileAccessPolicy, FileOwner } from "../../common/files/file-access-policy";
import { FilesService } from "../../common/files/files.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { TwoFactorGateService } from "../auth/two-factor-gate.service";

@Injectable()
export class PayrollProductPhotoPolicy implements FileAccessPolicy, OnModuleInit {
  readonly purpose = "payroll_product_photo";

  constructor(private readonly files: FilesService, private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService, private readonly twoFactor: TwoFactorGateService) {}

  onModuleInit() { this.files.registerPolicy(this); }

  async canUpload(user: AuthenticatedUser, owner: FileOwner) {
    return owner.ownerType === "PayrollProduct" && this.canAccess(user, owner.ownerId);
  }

  async canRead(user: AuthenticatedUser, file: StoredFile) {
    return file.ownerType === "PayrollProduct" && Boolean(file.ownerId && await this.canAccess(user, file.ownerId));
  }

  async canDelete() { return false; }

  private async canAccess(user: AuthenticatedUser, id: string) {
    const account = user.account;
    const permission = "permission.payroll.manage";
    if (account?.accountStatus !== "active" || (account.adminRole !== "system_admin" && !account.effectivePermissionKeys.includes(permission))) return false;
    if ((await this.scopes.resolve(user, [permission])).level !== "company") return false;
    await this.twoFactor.check(user, { stepUp: "payroll", allowPending: false });
    return Boolean(await this.prisma.payrollProduct.findUnique({ where: { id, deletedAt: null }, select: { id: true } }));
  }
}
