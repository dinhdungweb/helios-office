import { PrismaService } from "../../common/prisma/prisma.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { planScopeContains } from "./assignment-plan";
import type { StoredFile } from "@prisma/client";
import { Injectable, OnModuleInit } from "@nestjs/common";
import type { FileAccessPolicy, FileOwner } from "../../common/files/file-access-policy";
import { FilesService } from "../../common/files/files.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ATTENDANCE_SETUP_PERMISSION } from "./shifts.controller";
@Injectable()
export class AssignmentPlanFilesPolicy implements FileAccessPolicy, OnModuleInit {
  readonly purpose = "shift_plan_attachment" as const;
  constructor(private readonly files: FilesService, private readonly prisma: PrismaService, private readonly scopes: DataScopeService) {}
  onModuleInit() { this.files.registerPolicy(this); }
  async canUpload(user: AuthenticatedUser, owner: FileOwner) {
    return owner.ownerType === "UserAccount" && owner.ownerId === user.account?.id && (user.account?.adminRole === "system_admin" || !!user.account?.effectivePermissionKeys.includes(ATTENDANCE_SETUP_PERMISSION));
  }
  async canRead(user: AuthenticatedUser, file: StoredFile) {
    if (file.ownerType !== "UserAccount" || !file.ownerId) return false;
    if (await this.canUpload(user, { ownerType: file.ownerType, ownerId: file.ownerId })) return true;
    if (user.account?.adminRole !== "system_admin" && !user.account?.effectivePermissionKeys.includes(ATTENDANCE_SETUP_PERMISSION)) return false;
    const scope = await this.scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    const plans = await this.prisma.shiftAssignmentPlan.findMany({ where: { config: { path: ["fileIds"], array_contains: [file.id] } }, select: { scope: true } });
    return plans.some(plan => planScopeContains(scope, plan.scope as { level: string; departmentIds?: string[]; employeeIds?: string[] }));
  }
  async canDelete(user: AuthenticatedUser, file: StoredFile) { return file.ownerType === "UserAccount" && !!file.ownerId && this.canUpload(user, { ownerType: file.ownerType, ownerId: file.ownerId }); }
}
