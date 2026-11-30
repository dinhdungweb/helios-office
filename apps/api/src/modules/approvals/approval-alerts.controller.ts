import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../common/prisma/prisma.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { APPROVAL_ADMIN_PERMISSION } from "./engine/approval-org.service";
import { REQUEST_TYPE_LABEL, isRequestType } from "./engine/request-types";

const HOUR = 60 * 60_000;
const LIMIT = 100;

const PERSON = { select: { id: true, code: true, fullName: true, department: { select: { id: true, name: true } } } } as const;

// AP-24: what approval admins must look at (docs/design/approval-engine.md §10): steps past or near
// their deadline, requests the engine flagged (nobody to approve, a workflow error) and steps left
// with nobody to decide. Company-wide, for permission.approvals.manage.
@ApiTags("approvals")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(APPROVAL_ADMIN_PERMISSION)
@ApiBearerAuth()
@Controller("approvals/alerts")
export class ApprovalAlertsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOkResponse({ description: "Overdue and due-soon steps, flagged requests, steps nobody can decide." })
  async alerts() {
    const now = new Date();
    const stepInclude = {
      assignees: { where: { status: "pending" as const }, select: { onBehalfOfId: true, resolvedFrom: true, employee: { select: { id: true, fullName: true } } } },
      request: { select: { id: true, code: true, type: true, title: true, submittedAt: true, requester: PERSON } }
    };

    const [overdue, dueSoon, flagged, openSteps] = await Promise.all([
      this.prisma.approvalStep.findMany({ where: { status: "active", dueAt: { lte: now }, request: { status: "pending" } }, include: stepInclude, orderBy: { dueAt: "asc" }, take: LIMIT }),
      this.prisma.approvalStep.findMany({ where: { status: "active", dueAt: { gt: now, lte: new Date(now.getTime() + 24 * HOUR) }, request: { status: "pending" } }, include: stepInclude, orderBy: { dueAt: "asc" }, take: LIMIT }),
      this.prisma.request.findMany({
        where: { status: "pending", needsAttention: true },
        select: {
          id: true,
          code: true,
          type: true,
          title: true,
          submittedAt: true,
          requester: PERSON,
          actions: { where: { action: "error" }, orderBy: { createdAt: "desc" }, take: 1, select: { reason: true, createdAt: true } }
        },
        orderBy: { submittedAt: "asc" },
        take: LIMIT
      }),
      this.prisma.approvalStep.findMany({ where: { status: "active", request: { status: "pending" }, assignees: { none: { status: "pending" } } }, include: stepInclude, take: LIMIT })
    ]);

    const step = (row: (typeof overdue)[number]) => ({
      stepId: row.id,
      stepName: row.name,
      dueAt: row.dueAt,
      openedAt: row.openedAt,
      overdueHours: row.dueAt && row.dueAt <= now ? Math.round(((now.getTime() - row.dueAt.getTime()) / HOUR) * 10) / 10 : 0,
      handledAt: row.overdueHandledAt,
      assignees: row.assignees.map((item) => ({ id: item.employee.id, fullName: item.employee.fullName, resolvedFrom: item.resolvedFrom, onBehalfOfId: item.onBehalfOfId })),
      request: { ...row.request, typeLabel: isRequestType(row.request.type) ? REQUEST_TYPE_LABEL[row.request.type] : row.request.type }
    });

    const [pending, defaultWorkflow] = await Promise.all([
      this.prisma.request.count({ where: { status: "pending" } }),
      this.prisma.request.count({ where: { status: "pending", usedDefaultWorkflow: true } })
    ]);

    return {
      generatedAt: now,
      summary: { pending, overdue: overdue.length, dueSoon: dueSoon.length, needsAttention: flagged.length, unassigned: openSteps.length, defaultWorkflow },
      overdue: overdue.map(step),
      dueSoon: dueSoon.map(step),
      unassigned: openSteps.map(step),
      needsAttention: flagged.map((row) => ({
        id: row.id,
        code: row.code,
        type: row.type,
        typeLabel: isRequestType(row.type) ? REQUEST_TYPE_LABEL[row.type] : row.type,
        title: row.title,
        submittedAt: row.submittedAt,
        requester: row.requester,
        problem: row.actions[0]?.reason ?? "Không tìm được người duyệt theo quy trình: đơn đang chờ người quản trị quy trình.",
        problemAt: row.actions[0]?.createdAt ?? null
      }))
    };
  }
}
