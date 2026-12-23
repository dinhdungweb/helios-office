import {
  BadRequestException,
  Controller,
  DefaultValuePipe,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { TransferContext, RowIssue } from "../../common/import-export/import-export.types";
import { holdsAny } from "../../common/import-export/import-export.registry";
import { Workbook } from "exceljs";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { SALARY_MANAGE_PERMISSIONS } from "../salary-profiles/salary-profiles.service";
import { CONTRACT_MANAGE_KEYS } from "./contracts.service";
import { RECORDS, SALARIES, ContractSheetImports } from "./contract-sheet-imports";

type SealedRow = { row: number; data: { sealed: string } };
const metadata = {
  id: true,
  type: true,
  createdAt: true,
  updatedAt: true,
  status: true,
  totalRows: true,
  validRows: true,
  committedAt: true,
  createdBy: { select: { displayName: true } }
} as const;
const summary = (job: Prisma.ImportJobGetPayload<{ select: typeof metadata }>) => ({
  id: job.id,
  type: job.type,
  createdAt: job.createdAt,
  updatedAt: job.updatedAt,
  status: job.status,
  totalRows: job.totalRows,
  success: job.status === "committed" ? job.validRows : 0,
  validRows: job.validRows,
  owner: job.createdBy.displayName
});
const hidden = "contract.import.hide";
@ApiTags("contracts")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
@Controller("contracts/import")
export class ContractImportController {
  constructor(
    private readonly db: PrismaService,
    private readonly sheets: ContractSheetImports
  ) {}
  @Get("fields")
  async fields(@CurrentUser() user: AuthenticatedUser, @Query("type") type: string) {
    const salary = type === SALARIES;
    const fields = await this.sheets.fields(user, salary);
    const last = await this.db.importJob.findFirst({
      where: { createdById: user.account!.id, type: salary ? SALARIES : RECORDS },
      orderBy: { createdAt: "desc" },
      select: { options: true }
    });
    const previous = last?.options as { mapping?: { field: string; column: string }[]; replace?: boolean } | null;
    const mapping = previous?.mapping ?? [];
    return {
      fields,
      replace: salary && previous?.replace === true,
      mapping: mapping.filter((m) => fields.some((f) => f.key === m.field)),
      canPay: holdsAny(user, SALARY_MANAGE_PERMISSIONS)
    };
  }
  private async where(user: AuthenticatedUser): Promise<Prisma.ImportJobWhereInput> {
    const owner = user.account!.id;
    const removed = await this.db.auditLog.findMany({
      where: { action: hidden, actorAccountId: owner, entityType: "ImportJob" },
      select: { entityId: true }
    });
    return {
      createdById: owner,
      // A regular workbook can also include salary columns. Filter before counting and paging.
      ...(holdsAny(user, SALARY_MANAGE_PERMISSIONS)
        ? { type: { in: [RECORDS, SALARIES] } }
        : { type: RECORDS, options: { path: ["salaryScope"], equals: Prisma.DbNull } }),
      id: { notIn: removed.map((r) => r.entityId).filter((s): s is string => !!s) }
    };
  }
  @Get("history")
  async history(@CurrentUser() user: AuthenticatedUser, @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number) {
    if (page < 1 || page > 1000000) throw new BadRequestException();
    const where = await this.where(user);
    const [total, jobs] = await this.db.$transaction([
      this.db.importJob.count({ where }),
      this.db.importJob.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 50,
        skip: 50 * (page - 1),
        select: metadata
      })
    ]);
    return { total, items: jobs.map(summary) };
  }
  @Post("history/:id/hide")
  async hide(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const job = await this.db.importJob.findFirst({
      where: { AND: [await this.where(user), { id, status: { in: ["failed", "committed", "invalid"] } }] },
      select: { id: true }
    });
    if (!job) throw new NotFoundException();
    await this.db.auditLog.create({
      data: {
        actorAccountId: user.account!.id,
        actorId: user.account!.employeeId,
        action: hidden,
        entityType: "ImportJob",
        entityId: id
      }
    });
    return { id };
  }
  private async report(user: AuthenticatedUser, id: string) {
    const job = await this.db.importJob.findFirst({
      where: { AND: [await this.where(user), { id }] },
      include: { createdBy: { select: { displayName: true } } }
    });
    if (!job) throw new NotFoundException();
    const opts = job.options as TransferContext["options"];
    const ctx: TransferContext = {
      accountId: job.createdById,
      employeeId: null,
      scope: job.scope as unknown as TransferContext["scope"],
      options: opts,
      jobId: id
    };
    const labels = opts?.labels as Record<string, string>;
    const columns = (opts?.mapping as { field: string; column: string }[]).map(({ field, column }) => ({
      key: field,
      header: field === "employeeCode" ? "Nhân sự" : labels[field],
      column
    }));
    const rows = await this.sheets.report(
      (job.rows ?? []) as unknown as SealedRow[],
      (job.errors ?? []) as unknown as RowIssue[],
      ctx,
      job.type === SALARIES
    );
    return { ...summary(job), replace: opts?.replace === true, error: job.error, columns, rows };
  }
  @Get("history/:id")
  async detail(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number
  ) {
    if (page < 1 || page > 1000000) throw new BadRequestException();
    const report = await this.report(user, id);
    const bad = report.rows.filter((r) => r.issues.length);
    return {
      ...report,
      rows: report.rows.slice((page - 1) * 50, page * 50),
      bad: bad.length,
      issues: bad.reduce((sum, r) => sum + r.issues.length, 0)
    };
  }
  @Get("history/:id/errors")
  async errors(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const { columns, rows, type } = await this.report(user, id);
    const rejected = rows.filter((r) => r.issues.length);
    if (!rejected.length) throw new NotFoundException();
    const book = new Workbook();
    const sheet = book.addWorksheet("Sheet1");
    const dates = new Set(["startDate", "endDate", "signedDate", "effectiveFrom"]);
    const font = { name: "Calibri", size: 12, color: { argb: "FF000000" } };
    sheet.addRow([...columns.map((c) => c.header), "Lỗi"]).font = { ...font, bold: true };
    for (const row of rejected) {
      // Preserve text, including leading zeroes and formula-like values, for re-import.
      const values = columns.map(({ key }) => {
        const raw = row.cells[key] ?? "";
        // An empty shared string can be read back as its index. Keep "0" as text.
        if (type === SALARIES && raw === "") return null;
        return dates.has(key) ? raw.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1") : raw;
      });
      const messages = row.issues.map(({ column, message }) => {
        if (type === SALARIES && column === "code" && message.startsWith("Mã hợp đồng")) return message;
        const label = columns.find((c) => c.key === column)?.header;
        if (column === "employeeCode" && message === "Không nhận diện được") return "Nhân sự chưa nhập";
        return [label, message].filter(Boolean).join(" - ");
      });
      sheet.addRow([...values, messages.join("\n")]).font = font;
    }
    const file = Buffer.from(await book.xlsx.writeBuffer());
    return { fileName: `import-errors-${id}.xlsx`, base64: file.toString("base64") };
  }
}
