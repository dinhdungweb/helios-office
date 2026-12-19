import { ForbiddenException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { AuthenticatedUser } from "../auth/auth.types";

// The picker and profile updates must not resolve tasks from runs the caller cannot open.
export function workflowRunVisibility(user: AuthenticatedUser): Prisma.WorkflowRunWhereInput {
  if (user.account?.adminRole === "system_admin") return {};
  const me = user.account?.employeeId;
  if (!me) throw new ForbiddenException("Tài khoản chưa gắn hồ sơ nhân sự nên chưa dùng được quy trình.");
  return {
    OR: [
      { createdById: me }, { managerId: me }, { followerIds: { has: me } },
      { tasks: { some: { assigneeIds: { has: me } } } }
    ]
  };
}
