import { Injectable, OnModuleInit } from "@nestjs/common";
import type { FileAccessPolicy, FileOwner } from "../../common/files/file-access-policy";
import { FilesService } from "../../common/files/files.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";

// Who may configure approval workflows (same as ApprovalWorkflowsController).
export const WORKFLOW_ADMIN_PERMISSIONS = ["permission.approvals.manage", "employees.department.manage", "system.accounts.manage"] as const;

function isWorkflowAdmin(user: AuthenticatedUser) {
  const account = user.account;
  if (!account) return false;
  return account.adminRole === "system_admin" || WORKFLOW_ADMIN_PERMISSIONS.some((key) => account.effectivePermissionKeys.includes(key));
}

// AP-26: files attached to an email node of a workflow, owned by the workflow. Those who configure
// workflows upload, read and remove them; the worker reads them itself when it sends the email.
@Injectable()
export class WorkflowAttachmentFilePolicy implements FileAccessPolicy, OnModuleInit {
  readonly purpose = "workflow_attachment" as const;

  constructor(
    private readonly files: FilesService,
    private readonly prisma: PrismaService
  ) {}

  onModuleInit() {
    this.files.registerPolicy(this);
  }

  async canUpload(user: AuthenticatedUser, owner: FileOwner) {
    if (!isWorkflowAdmin(user)) return false;
    return (await this.prisma.approvalWorkflowDefinition.count({ where: { id: owner.ownerId } })) > 0;
  }

  async canRead(user: AuthenticatedUser) {
    return isWorkflowAdmin(user);
  }

  async canDelete(user: AuthenticatedUser) {
    return isWorkflowAdmin(user);
  }
}
