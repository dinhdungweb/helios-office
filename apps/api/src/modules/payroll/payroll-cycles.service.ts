import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { CreatePayrollCycleDto } from "./payroll-cycle.dto";

const summary = {
  id: true, name: true, periodStart: true, periodEnd: true, status: true, templateId: true, templateVersion: true,
  pinnedTemplate: { select: { name: true, template: { select: { code: true } } } }
} satisfies Prisma.PayrollCycleSelect;

@Injectable()
export class PayrollCyclesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  listSummaries() {
    return this.prisma.payrollCycle.findMany({
      orderBy: [{ periodStart: "desc" }, { name: "asc" }, { id: "asc" }],
      select: summary
    });
  }

  async create(user: AuthenticatedUser, input: CreatePayrollCycleDto) {
    const [year, month] = input.month.split("-").map(Number);
    const periodStart = new Date(Date.UTC(year, month - 1, 1));
    const periodEnd = new Date(Date.UTC(year, month, 0));

    try {
      return await this.prisma.$transaction(async (tx) => {
        // A shared row lock keeps the chosen version active until the cycle and its audit are committed.
        const [template] = await tx.$queryRaw<{ currentVersion: number; archivedAt: Date | null }[]>`
          SELECT "currentVersion", "archivedAt" FROM "PayrollTemplate"
          WHERE "id" = ${input.templateId} FOR SHARE
        `;
        if (!template) throw new NotFoundException("Không tìm thấy mẫu bảng lương.");
        if (template.archivedAt) throw new ConflictException("Mẫu bảng lương đã ngừng sử dụng.");
        if (template.currentVersion !== input.templateVersion) {
          throw new ConflictException("Mẫu đã có phiên bản mới. Hãy tải lại danh sách và chọn lại mẫu.");
        }
        const pinned = await tx.payrollTemplateVersion.findUniqueOrThrow({
          where: { templateId_number: { templateId: input.templateId, number: input.templateVersion } },
          select: { name: true }
        });
        const cycle = await tx.payrollCycle.create({
          data: {
            name: `${pinned.name} - Tháng ${String(month).padStart(2, "0")}/${year}`,
            templateId: input.templateId, templateVersion: input.templateVersion, periodStart, periodEnd
          },
          select: summary
        });
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            actorId: user.account?.employeeId, actorAccountId: user.account?.id,
            action: "payroll_cycle.create", entityType: "PayrollCycle", entityId: cycle.id,
            afterValue: { templateId: input.templateId, templateVersion: input.templateVersion, month: input.month }
          }
        });
        return cycle;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Mẫu này đã có kỳ lương trong tháng đã chọn.");
      }
      throw error;
    }
  }
}
