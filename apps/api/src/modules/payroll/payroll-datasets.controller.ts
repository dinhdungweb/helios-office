import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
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
import { coversPayrollCycle } from "./payroll-cycle-scope";
import { PayrollCycleIdPipe } from "./payroll-cycle-id.pipe";
import { ImportPayrollDatasetDto, readPayrollDataset } from "./payroll-dataset-import";
import { openPayrollRows, sealPayrollRows } from "./payroll-datasets";
import { PAYROLL_IMPORT_MAX_BYTES } from "./payroll-workbook";

const manage = "permission.payroll.manage";
const limits = { fileSize: PAYROLL_IMPORT_MAX_BYTES, files: 1, fields: 5, fieldSize: 1024 };
type Owner = { templateId: string } | { cycleId: string };

@ApiTags("payroll")
@ApiBearerAuth()
@Controller()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(manage)
@RequireTwoFactorStepUp("payroll")
export class PayrollDatasetsController {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService,
    private readonly pii: PiiCipherService, private readonly audit: AuditService) {}

  @Get("payroll-templates/:id/datasets")
  @Header("Cache-Control", "private, no-store")
  @ApiOperation({ summary: "Dữ liệu tính toán lương đã import vào loại bảng lương" })
  async templateDatasets(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) templateId: string) {
    await this.checkTemplate(this.prisma, user, templateId);
    const rows = await this.prisma.payrollDataset.findMany({ where: { templateId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    return rows.map(({ id, keyword, name, columns, rowsCipher }) => ({ id, keyword, name, columns: columns as string[], rows: openPayrollRows(this.pii, rowsCipher) }));
  }

  @Post("payroll-templates/:id/datasets")
  @HttpCode(200)
  @SkipAudit()
  @UseInterceptors(FileInterceptor("file", { limits }))
  importTemplate(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) templateId: string,
    @Body() input: ImportPayrollDatasetDto, @UploadedFile() file?: Express.Multer.File) {
    return this.save(user, { templateId }, input, file);
  }

  @Get("payroll-cycles/:id/datasets")
  @Header("Cache-Control", "private, no-store")
  @ApiOperation({ summary: "Danh sách dữ liệu tính toán lương đã import riêng cho kỳ" })
  async cycleDatasets(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) cycleId: string) {
    await this.checkCycle(this.prisma, user, cycleId);
    return this.prisma.payrollDataset.findMany({ where: { cycleId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, keyword: true, name: true } });
  }

  @Post("payroll-cycles/:id/datasets")
  @HttpCode(200)
  @SkipAudit()
  @UseInterceptors(FileInterceptor("file", { limits }))
  importCycle(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) cycleId: string,
    @Body() input: ImportPayrollDatasetDto, @UploadedFile() file?: Express.Multer.File) {
    return this.save(user, { cycleId }, input, file);
  }

  private async save(user: AuthenticatedUser, owner: Owner, input: ImportPayrollDatasetDto, file?: Express.Multer.File) {
    if (!file?.originalname.toLowerCase().endsWith(".xlsx") || !file.buffer?.length) throw new BadRequestException("Chọn tệp Excel .xlsx.");
    const { columns, rows } = await readPayrollDataset(file.buffer, input);
    const keyword = input.keyword.toUpperCase();
    try {
      return await this.prisma.$transaction(async (tx) => {
        if ("cycleId" in owner) {
          await tx.$queryRaw`SELECT "id" FROM "PayrollCycle" WHERE "id" = ${owner.cycleId} FOR UPDATE`;
          const cycle = await this.checkCycle(tx, user, owner.cycleId);
          if (cycle.status !== "draft") throw new ConflictException("Chỉ import vào bảng lương chưa chốt.");
          if (await tx.payrollCalculationRun.count({ where: { payrollCycleId: owner.cycleId, status: { in: ["queued", "running"] } } })) {
            throw new ConflictException("Bảng lương đang tính toán. Hãy chờ hoàn tất.");
          }
        } else if ((await this.checkTemplate(tx, user, owner.templateId)).archivedAt) {
          throw new ConflictException("Mẫu bảng lương đã ngừng sử dụng.");
        }
        const data = { keyword, name: input.name, columns, rowsCipher: sealPayrollRows(this.pii, rows), rowCount: rows.length };
        if (input.datasetId && !(await tx.payrollDataset.count({ where: { id: input.datasetId, ...owner } }))) {
          throw new NotFoundException("Không tìm thấy dữ liệu đã import.");
        }
        const saved = input.datasetId
          ? await tx.payrollDataset.update({ where: { id: input.datasetId }, data, select: { id: true } })
          : await tx.payrollDataset.create({ data: { ...data, ...owner, createdById: user.account?.employeeId }, select: { id: true } });
        const cycle = "cycleId" in owner;
        await tx.auditLog.create({ data: {
          ...this.audit.contextFields(), actorId: user.account?.employeeId, actorAccountId: user.account?.id,
          entityType: cycle ? "PayrollCycle" : "PayrollTemplate", entityId: cycle ? owner.cycleId : owner.templateId,
          action: cycle ? "payroll_cycle.dataset.import" : "payroll_template.dataset.import",
          afterValue: { datasetId: saved.id, keyword, rows: rows.length, replaced: Boolean(input.datasetId) }
        } });
        return { id: saved.id, keyword, rows: rows.length };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException(`Từ khóa ${keyword} đã có dữ liệu. Chọn dữ liệu đó ở ô DATA để thay thế.`);
      }
      throw error;
    }
  }

  // The rows hold pay data of anyone in the company, not only of the people in the caller's scope.
  private async checkTemplate(tx: Prisma.TransactionClient, user: AuthenticatedUser, id: string) {
    const template = await tx.payrollTemplate.findUnique({ where: { id }, select: { archivedAt: true } });
    if (!template) throw new NotFoundException("Không tìm thấy mẫu bảng lương.");
    if ((await this.scopes.resolve(user, [manage])).level !== "company") throw new ForbiddenException("Cần quyền quản lý lương toàn công ty.");
    return template;
  }

  private async checkCycle(tx: Prisma.TransactionClient, user: AuthenticatedUser, id: string) {
    const cycle = await tx.payrollCycle.findFirst({ where: { id, deletedAt: null }, select: { status: true } });
    if (!cycle) throw new NotFoundException("Không tìm thấy bảng lương.");
    if (!(await coversPayrollCycle(tx, id, await this.scopes.resolve(user, [manage]), this.scopes))) {
      throw new ForbiddenException("Cần quyền quản lý toàn bộ nhân sự của kỳ.");
    }
    return cycle;
  }
}
