import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { ImportJob } from "@prisma/client";
import type { AuthenticatedUser } from "../../modules/auth/auth.types";
import { AuditService } from "../audit/audit.service";
import { DataScopeService } from "../data-scope/data-scope.service";
import type { ResolvedScope } from "../data-scope/data-scope.types";
import { ObjectStorageService } from "../files/object-storage.service";
import { PrismaService } from "../prisma/prisma.service";
import { IMPORTS_QUEUE } from "../queue/queue.constants";
import { QueueService } from "../queue/queue.service";
import { ImportExportRegistry } from "./import-export.registry";
import type { MappingOptions, RowIssue, TransferContext } from "./import-export.types";
import { readMappedSheet, readSheet, validateMapping, writeSheet } from "./spreadsheet";

export const MAX_IMPORT_ROWS = 5_000;
const PREVIEW_ROWS = 20;
// Trial import-detail lists 50 rows a page ("Hiển thị 1 - 50 / 50 bản ghi").
export const PREVIEW_PAGE_SIZE = 50;
const ERRORS_SHOWN = 500;

export type ImportJobData = { jobId: string };

const asJson = (value: unknown) => value as Prisma.InputJsonValue;

// upload (purpose import_file) → create → worker validates every row → the user reviews errors and
// a preview → commit → worker writes the valid rows through the handler (docs/design/import-export.md).
@Injectable()
export class ImportsService {
  private readonly logger = new Logger(ImportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ImportExportRegistry,
    private readonly dataScope: DataScopeService,
    private readonly storage: ObjectStorageService,
    private readonly queue: QueueService,
    private readonly audit: AuditService
  ) {}

  async template(user: AuthenticatedUser, type: string) {
    const handler = this.registry.importHandler(type);
    this.registry.assertAllowed(user, handler);
    if (handler.templateFile) return handler.templateFile(user);
    if (handler.mappingFields) throw new BadRequestException("This import reads the columns you map, so it has no template");
    return { fileName: `mau-import-${handler.type}.xlsx`, body: await writeSheet(handler.title, handler.columns, [], { withExamples: true }) };
  }

  async create(user: AuthenticatedUser, input: { type: string; fileId: string; options?: Record<string, unknown> }) {
    const handler = this.registry.importHandler(input.type);
    this.registry.assertAllowed(user, handler);
    const accountId = user.account!.id;
    const fields = handler.mappingFieldsFor ? await handler.mappingFieldsFor(user) : handler.mappingFields;
    const mapping = fields ? this.mappingOptions(input.options, fields) : null;
    const options = handler.prepareOptions ? await handler.prepareOptions(input.options,user,mapping) : mapping;
    if (!handler.prepareOptions && !handler.mappingFields && input.options) throw new BadRequestException("This import type takes no options");

    const file = await this.prisma.storedFile.findUnique({ where: { id: input.fileId } });
    if (!file || file.status !== "ready" || file.purpose !== "import_file" || file.ownerId !== accountId) {
      throw new BadRequestException("File is not a completed import upload of this account");
    }

    const scope = await this.dataScope.resolve(user, handler.permissionKeys);
    const job = await this.prisma.$transaction(async (tx) => {
      const created = await tx.importJob.create({
        data: { type: handler.type, fileId: file.id, createdById: accountId, scope: asJson(scope), options: options ? asJson(options) : Prisma.JsonNull }
      });
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorAccountId: accountId,
          action: "import.create",
          entityType: "ImportJob",
          entityId: created.id,
          afterValue: asJson({ type: handler.type, fileId: file.id, fileName: file.fileName })
        }
      });
      return created;
    });

    await this.enqueue(job, "validate", "validating");
    return this.view(job);
  }

  async get(user: AuthenticatedUser, id: string, page?: number) {
    if (page !== undefined && (!Number.isInteger(page) || page < 1 || page > 1_000)) throw new BadRequestException("Trang không hợp lệ.");
    return this.view(await this.findOwn(user, id), page);
  }

  // HR-35: leaving the review page abandons the job. Staged rows (sealed
  // personal data for profile imports) are erased and it can no longer commit.
  async cancel(user: AuthenticatedUser, id: string) {
    const job = await this.findOwn(user, id);
    this.registry.assertAllowed(user, this.registry.importHandler(job.type));
    await this.prisma.$transaction(async tx => {
      const cancelled = await tx.importJob.updateMany({ where: { id: job.id, status: { in: ["validated", "invalid"] } }, data: { status: "failed", error: "Đã hủy import.", rows: asJson([]) } });
      if (cancelled.count === 0) throw new ConflictException(`The import is ${job.status} and cannot be cancelled`);
      await tx.auditLog.create({ data: { actorAccountId: job.createdById, action: "import.cancel", entityType: "ImportJob", entityId: job.id, afterValue: asJson({ type: job.type, from: job.status }) } });
    });
    return this.view({ ...job, status: "failed", error: "Đã hủy import.", rows: [] });
  }

  async commit(user: AuthenticatedUser, id: string, skipInvalid: boolean) {
    const job = await this.findOwn(user, id);
    this.registry.assertAllowed(user, this.registry.importHandler(job.type));

    if (job.status === "invalid" && !skipInvalid) {
      throw new ConflictException("The file has invalid rows; fix them or commit with skipInvalid");
    }
    if (job.validRows === 0) {
      throw new ConflictException("There are no valid rows to import");
    }
    // Claim the job atomically so a double click cannot import twice.
    const claimed = await this.prisma.importJob.updateMany({
      where: { id: job.id, status: { in: skipInvalid ? ["validated", "invalid"] : ["validated"] } },
      data: { status: "committing" }
    });
    if (claimed.count === 0) {
      throw new ConflictException(`The import is ${job.status} and cannot be committed`);
    }

    await this.enqueue({ ...job, status: "committing" }, "commit", job.status);
    return this.view({ ...job, status: "committing" });
  }

  // Worker: parse the sheet and validate every row through the handler.
  async validateJob(jobId: string) {
    const job = await this.prisma.importJob.findUnique({ where: { id: jobId }, include: { file: true } });
    if (!job || job.status !== "validating") return { skipped: true };

    try {
      const handler = this.registry.importHandler(job.type);
      const body = await this.storage.get(job.file.objectKey);
      if (body.length > 100 * 1024 * 1024 || (job.file.size != null && body.length !== job.file.size))
        throw new BadRequestException("Dung lượng file đã thay đổi hoặc vượt 100 MB.");
      const sheet = handler.mappingFields
        ? { rows: await readMappedSheet(body, job.options as unknown as MappingOptions), missingColumns: [] }
        : await readSheet(body, handler.columns);

      const fileErrors: RowIssue[] = sheet.missingColumns.map((column) => ({ row: 1, column: column.key, message: `Thiếu cột "${column.header}"` }));
      if (sheet.rows.length === 0 && fileErrors.length === 0) fileErrors.push({ row: 1, message: "File không có dòng dữ liệu nào" });
      if (sheet.rows.length > MAX_IMPORT_ROWS) fileErrors.push({ row: 1, message: `File có ${sheet.rows.length} dòng, tối đa ${MAX_IMPORT_ROWS}` });

      if (fileErrors.length) {
        await this.prisma.importJob.update({
          where: { id: job.id },
          data: { status: "invalid", totalRows: sheet.rows.length, validRows: 0, errors: asJson(fileErrors), rows: asJson([]) }
        });
        return { status: "invalid" };
      }

      const results = await handler.validate(sheet.rows, this.context(job));
      const errors: RowIssue[] = results.flatMap((result) => (result.errors ?? []).map((issue) => ({ row: result.row, ...issue })));
      const valid = results.filter((result) => !result.errors?.length && result.data !== undefined).map(({ row, data }) => ({ row, data }));

      await this.prisma.importJob.update({
        where: { id: job.id },
        data: {
          status: errors.length ? "invalid" : "validated",
          totalRows: sheet.rows.length,
          validRows: valid.length,
          errors: asJson(errors),
          rows: asJson(valid)
        }
      });
      return { status: errors.length ? "invalid" : "validated", rows: sheet.rows.length, errors: errors.length };
    } catch (error) {
      return this.fail(job.id, error);
    }
  }

  // Worker: write the valid rows. Handlers commit in one transaction, so a failure changes nothing.
  async commitJob(jobId: string) {
    const job = await this.prisma.importJob.findUnique({ where: { id: jobId } });
    if (!job || job.status !== "committing") return { skipped: true };

    try {
      const handler = this.registry.importHandler(job.type);
      const result = await handler.commit((job.rows as Array<{ row: number; data: unknown }>) ?? [], this.context(job));

      await this.prisma.$transaction([
        this.prisma.importJob.update({ where: { id: job.id }, data: { status: "committed", result: asJson(result), committedAt: new Date(), ...(!handler.retainRowsOnCommit ? { rows: asJson([]) } : {}) } }),
        this.prisma.auditLog.create({
          data: {
            actorAccountId: job.createdById,
            action: "import.commit",
            entityType: "ImportJob",
            entityId: job.id,
            afterValue: asJson({ type: job.type, rows: job.validRows, result })
          }
        })
      ]);
      return { status: "committed", ...result };
    } catch (error) {
      return this.fail(job.id, error);
    }
  }

  // "Từ hàng", "Đến hàng" and the field → column pairs the user chose on a mapping import.
  private mappingOptions(raw: unknown, fields: readonly { key: string; label: string; required?: boolean }[]): MappingOptions {
    const input = (raw ?? {}) as { fromRow?: unknown; toRow?: unknown; mapping?: unknown };
    const options: MappingOptions = {
      fromRow: Number(input.fromRow ?? 2),
      toRow: input.toRow === null || input.toRow === undefined || input.toRow === "" ? null : Number(input.toRow),
      mapping: Array.isArray(input.mapping)
        ? input.mapping.map((pair) => ({ field: String((pair as { field?: unknown }).field ?? ""), column: String((pair as { column?: unknown }).column ?? "") }))
        : []
    };
    const errors = validateMapping(options, fields);
    if (errors.length) throw new BadRequestException(errors[0]);
    return options;
  }

  private context(job: ImportJob): TransferContext {
    return { accountId: job.createdById, employeeId: null, scope: job.scope as unknown as ResolvedScope,jobId:job.id,...(job.options&&typeof job.options==="object"&&!Array.isArray(job.options)?{options:job.options as Record<string,unknown>}:{}) };
  }

  private async enqueue(job: ImportJob, step: "validate" | "commit", statusOnFailure: ImportJob["status"]) {
    try {
      await this.queue.add(IMPORTS_QUEUE, step, { jobId: job.id } satisfies ImportJobData, { attempts: 1 });
    } catch (error) {
      this.logger.warn(`Import ${job.id} not queued: ${(error as Error).message}`);
      await this.prisma.importJob.update({
        where: { id: job.id },
        data: step === "validate" ? { status: "failed", error: "Hàng đợi xử lý không hoạt động" } : { status: statusOnFailure }
      });
      throw new ServiceUnavailableException("Background processing is unavailable, try again later");
    }
  }

  private async fail(jobId: string, error: unknown) {
    this.logger.error(`Import ${jobId} failed: ${(error as Error).message}`);
    await this.prisma.importJob.update({ where: { id: jobId }, data: { status: "failed", error: (error as Error).message.slice(0, 500) } });
    return { status: "failed" };
  }

  private async findOwn(user: AuthenticatedUser, id: string) {
    const job = await this.prisma.importJob.findFirst({ where: { id, createdById: user.account?.id ?? "" } });
    if (!job) throw new NotFoundException(`Import ${id} was not found`);
    return job;
  }

  private async view(job: ImportJob, page?: number) {
    const errors = (job.errors as RowIssue[] | null) ?? [];
    const rows = (job.rows as Array<{ row: number; data: unknown }> | null) ?? [];
    const handler = this.registry.importHandler(job.type);
    // Domain hooks can authorize every sealed row and compute whole-file
    // conflict counts before the response is limited to twenty preview rows.
    const [first, last] = page ? [(page - 1) * PREVIEW_PAGE_SIZE, page * PREVIEW_PAGE_SIZE] : [0, PREVIEW_ROWS];
    const preview = handler.previewRows ? (await handler.previewRows(rows, this.context(job))).slice(first, last) : rows.slice(first, last);
    return {
      id: job.id,
      type: job.type,
      status: job.status,
      totalRows: job.totalRows,
      validRows: job.validRows,
      invalidRows: new Set(errors.filter((issue) => issue.row > 1).map((issue) => issue.row)).size,
      errorCount: errors.length,
      errors: errors.slice(0, ERRORS_SHOWN),
      preview,
      previewTotal: rows.length,
      previewPage: page ?? null,
      result: job.result,
      error: job.error,
      createdAt: job.createdAt,
      committedAt: job.committedAt
    };
  }
}
