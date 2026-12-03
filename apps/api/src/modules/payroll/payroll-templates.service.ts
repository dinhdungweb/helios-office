import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { isDeepStrictEqual } from "node:util";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PayrollFormulaError } from "./payroll-expression";
import { identifyPayrollTemplate, readPayrollSettings } from "./payroll-settings";
import { validatePayrollTemplateColumns } from "./payroll-template-preview";
import type { CreatePayrollTemplateDto, UpdatePayrollTemplateDto } from "./payroll-templates.dto";

const summary = {
  id: true, code: true, name: true, currentVersion: true, archivedAt: true, updatedAt: true
} satisfies Prisma.PayrollTemplateSelect;

function prepareColumns(columns: CreatePayrollTemplateDto["columns"]) {
  try {
    return validatePayrollTemplateColumns(columns);
  } catch (error) {
    if (!(error instanceof PayrollFormulaError)) throw error;
    throw new BadRequestException(error.message);
  }
}

@Injectable()
export class PayrollTemplatesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list() {
    return this.prisma.payrollTemplate.findMany({
      orderBy: [{ archivedAt: { sort: "asc", nulls: "first" } }, { updatedAt: "desc" }, { id: "asc" }],
      select: summary
    });
  }

  async codePolicy() {
    const { templateCode: { allowManual } } = await readPayrollSettings(this.prisma);
    return { allowManual };
  }

  async detail(id: string, version?: number) {
    const template = await this.prisma.payrollTemplate.findUnique({
      where: { id },
      select: { ...summary, versions: { orderBy: { number: "desc" }, select: { number: true, createdAt: true } } }
    });
    if (!template) throw new NotFoundException("Không tìm thấy mẫu bảng lương.");
    const snapshot = await this.prisma.payrollTemplateVersion.findUnique({
      where: { templateId_number: { templateId: id, number: version ?? template.currentVersion } },
      select: { number: true, name: true, columns: true }
    });
    if (!snapshot) throw new NotFoundException("Không tìm thấy phiên bản mẫu bảng lương.");
    return { ...template, snapshot };
  }

  async create(user: AuthenticatedUser, input: CreatePayrollTemplateDto) {
    const name = input.name.trim();
    const columns = prepareColumns(input.columns);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const code = await identifyPayrollTemplate(tx, user, input.code);
        const template = await tx.payrollTemplate.create({
          data: {
            code, name,
            versions: { create: { number: 1, name, columns } }
          },
          select: summary
        });
        await this.writeAudit(tx, user, "payroll_template.create", template.id, null, { version: 1, archived: false });
        return template;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Mã loại bảng lương đã tồn tại.");
      }
      throw error;
    }
  }

  async update(user: AuthenticatedUser, id: string, input: UpdatePayrollTemplateDto) {
    const name = input.name.trim();
    const columns = prepareColumns(input.columns);
    return this.prisma.$transaction(async (tx) => {
      const template = await this.activeVersion(tx, id, input.expectedVersion);
      const current = await tx.payrollTemplateVersion.findUniqueOrThrow({
        where: { templateId_number: { templateId: id, number: template.currentVersion } }
      });
      if (name === current.name && isDeepStrictEqual(columns, current.columns)) return template;
      const number = template.currentVersion + 1;
      const result = await tx.payrollTemplate.updateMany({
        where: { id, currentVersion: input.expectedVersion, archivedAt: null },
        data: { name, currentVersion: number }
      });
      if (!result.count) throw new ConflictException("Mẫu đã thay đổi. Hãy tải bản mới nhất rồi sửa lại.");
      await tx.payrollTemplateVersion.create({ data: { templateId: id, number, name, columns } });
      await this.writeAudit(tx, user, "payroll_template.update", id,
        { version: input.expectedVersion, archived: false }, { version: number, archived: false });
      return tx.payrollTemplate.findUniqueOrThrow({ where: { id }, select: summary });
    });
  }

  archive(user: AuthenticatedUser, id: string, expectedVersion: number) {
    return this.prisma.$transaction(async (tx) => {
      await this.activeVersion(tx, id, expectedVersion);
      const result = await tx.payrollTemplate.updateMany({
        where: { id, currentVersion: expectedVersion, archivedAt: null },
        data: { archivedAt: new Date() }
      });
      if (!result.count) throw new ConflictException("Mẫu đã thay đổi. Hãy tải bản mới nhất rồi thử lại.");
      await this.writeAudit(tx, user, "payroll_template.archive", id,
        { version: expectedVersion, archived: false }, { version: expectedVersion, archived: true });
      return tx.payrollTemplate.findUniqueOrThrow({ where: { id }, select: summary });
    });
  }

  private async activeVersion(tx: Prisma.TransactionClient, id: string, expectedVersion: number) {
    const template = await tx.payrollTemplate.findUnique({ where: { id }, select: summary });
    if (!template) throw new NotFoundException("Không tìm thấy mẫu bảng lương.");
    if (template.archivedAt) throw new ConflictException("Mẫu bảng lương đã ngừng sử dụng.");
    if (template.currentVersion !== expectedVersion) {
      throw new ConflictException("Mẫu đã thay đổi. Hãy tải bản mới nhất rồi thử lại.");
    }
    return template;
  }

  private async writeAudit(
    tx: Prisma.TransactionClient, user: AuthenticatedUser, action: string, id: string,
    before: Prisma.InputJsonObject | null, after: Prisma.InputJsonObject
  ) {
    await tx.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: user.account?.employeeId, actorAccountId: user.account?.id,
        action, entityType: "PayrollTemplate", entityId: id,
        beforeValue: before ?? Prisma.DbNull, afterValue: after
      }
    });
  }
}
