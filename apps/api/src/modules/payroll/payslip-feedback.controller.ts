import { PayrollCycleIdPipe } from "./payroll-cycle-id.pipe";
import { Body, ConflictException, Controller, Get, Header, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Prisma } from "@prisma/client";
import { IsString, Matches, MaxLength } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { lockPayrollSettings, readPayrollSettings } from "./payroll-settings";
import { visibleCycle } from "./payslips.controller";

const field = { table: "PayrollPayslipMessage", column: "bodyCipher" };
const manager = "permission.payroll.manage";

class FeedbackDto {
  @IsString() @Matches(/\S/) @MaxLength(2000) message!: string;
}

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payslips")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireTwoFactorStepUp("payroll")
export class PayslipFeedbackController {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService, private readonly pii: PiiCipherService,
    private readonly audit: AuditService) {}

  @Get("me/:cycleId/feedback")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  myFeedback(@CurrentUser() user: AuthenticatedUser, @Param("cycleId", PayrollCycleIdPipe) cycleId: string) {
    return this.feedback(user, { cycleId });
  }

  @Post("me/:cycleId/feedback")
  @SkipAudit()
  myMessage(@CurrentUser() user: AuthenticatedUser, @Param("cycleId", PayrollCycleIdPipe) cycleId: string, @Body() dto: FeedbackDto) {
    return this.feedback(user, { cycleId }, dto.message.trim());
  }

  @Get(":id/feedback")
  @RequirePermissions(manager)
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  hrFeedback(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.feedback(user, { id });
  }

  @Post(":id/feedback")
  @RequirePermissions(manager)
  @SkipAudit()
  reply(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: FeedbackDto) {
    return this.feedback(user, { id }, dto.message.trim());
  }

  private async feedback(user: AuthenticatedUser, selection: { id: string } | { cycleId: string }, message?: string) {
    const account = user.account;
    const fromHr = "id" in selection;
    if (!account || (!fromHr && !account.employeeId)) throw new NotFoundException("Không tìm thấy phiếu lương.");
    const scope = fromHr ? await this.scopes.resolve(user, [manager]) : null;
    return this.prisma.$transaction(async (tx) => {
      const locate = async (): Promise<Prisma.PayrollItemWhereInput> => fromHr && scope ? {
        id: selection.id, ...this.scopes.viaEmployee(scope), payrollCycle: { deletedAt: null }
      } : { employeeId: account.employeeId!, payrollCycleId: "cycleId" in selection ? selection.cycleId : undefined,
        payrollCycle: visibleCycle(await readPayrollSettings(tx)) };
      const select = { id: true, payrollCycleId: true, payrollCycle: { select: { status: true, lockedAt: true, publishedAt: true, showPayslip: true } } } as const;
      let item = await tx.payrollItem.findFirst({ where: await locate(), select });
      if (!item) throw new NotFoundException("Không tìm thấy phiếu lương.");
      if (message !== undefined) {
        await tx.$queryRaw`SELECT "id" FROM "PayrollCycle" WHERE "id" = ${item.payrollCycleId} FOR UPDATE`;
        await lockPayrollSettings(tx);
        item = await tx.payrollItem.findFirst({ where: await locate(), select });
        if (!item) throw new NotFoundException("Không tìm thấy phiếu lương.");
      }
      const settings = await readPayrollSettings(tx);
      const cycle = item.payrollCycle;
      const pastLock = !cycle.lockedAt ? await tx.auditLog.findFirst({ where: { entityType: "PayrollCycle", entityId: item.payrollCycleId, action: "payroll_cycle.lock" },
        orderBy: { createdAt: "desc" }, select: { createdAt: true } }) : null;
      const from = cycle.lockedAt ?? pastLock?.createdAt ?? cycle.publishedAt;
      const limit = settings.payslipFeedbackDays;
      const expiresAt = limit === null || !from ? null : new Date(from.getTime() + limit * 86_400_000);
      const canWrite = cycle.showPayslip && cycle.status !== "draft" && (limit === null || Boolean(expiresAt && Date.now() < expiresAt.getTime()));
      if (message !== undefined) {
        if (!canWrite) throw new ConflictException("Phiếu lương chưa mở trao đổi hoặc đã hết thời hạn.");
        if (fromHr && !(await tx.payrollPayslipMessage.count({ where: { payrollItemId: item.id, fromHr: false } }))) {
          throw new ConflictException("Nhân viên chưa gửi nội dung trao đổi.");
        }
        const created = await tx.payrollPayslipMessage.create({ data: { payrollItemId: item.id, authorAccountId: account.id,
          fromHr, bodyCipher: this.pii.encrypt(message, field) } });
        await tx.auditLog.create({ data: { ...this.audit.contextFields(), actorAccountId: account.id, actorId: account.employeeId,
          action: "payslip.feedback.send", entityType: "PayrollItem", entityId: item.id, afterValue: { messageId: created.id, fromHr } } });
      }
      const messages = await tx.payrollPayslipMessage.findMany({ where: { payrollItemId: item.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100 });
      return { canWrite: canWrite && (!fromHr || messages.some((entry) => !entry.fromHr) || Boolean(await tx.payrollPayslipMessage.findFirst({
        where: { payrollItemId: item.id, fromHr: false }, select: { id: true }
      }))), expiresAt, messages: messages.reverse().map(({ id, createdAt, fromHr: authorIsHr, bodyCipher }) => ({
        id, createdAt, fromHr: authorIsHr, body: this.pii.decrypt(bodyCipher, field)
      })) };
    });
  }
}
