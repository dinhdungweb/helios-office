import {payrollTemplateSource} from "./payroll-attendance-template-source";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { PayrollCycleCalculationDto, PayrollCycleCalculationSegmentDto, RecalculatePayrollRowDto } from "./payroll-cycle-calculation.dto";
import { PayrollCyclePreviewService } from "./payroll-cycle-preview.service";
import type { PayrollFieldImportRow } from "./payroll-cycle-field-import";
import { coversPayrollCycle } from "./payroll-cycle-scope";
import { payrollCycleContext, payrollDependents, payrollEmployeeContext, payrollPersonContext, payrollPersonSelect, usesDependents } from "./payroll-datasets";
import { parsePayrollNumber, PayrollFormulaError } from "./payroll-expression";
import { openPayrollCalculation, openPayrollFieldNotes, openPayrollImportData, payrollAmounts,
  sealPayrollCalculation, sealPayrollFieldNotes, sealPayrollImport } from "./payroll-money";
import { calculationWorkRanges, dayKey, PIECEWORK_AMOUNT, pieceworkTotals, usesPiecework } from "./payroll-piecework";
import { NUMBER_DEPENDENT, payrollSystemKeys } from "./payroll-system-keys";
import { previewPayrollTemplate, type PayrollFormulaProblem, type PayrollRowContext } from "./payroll-template-preview";
import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";

function pickInputs(record: Record<string, string>, keys: Set<string>) {
  return Object.fromEntries([...keys].filter((key) => Object.hasOwn(record, key)).map((key) => {
    const value = record[key];
    if (typeof value !== "string" || value.length > 120) throw new BadRequestException(`Giá trị đầu vào không hợp lệ cho ${key}.`);
    return [key, value.trim()];
  }));
}

function amount(values: Record<string, string>, key: string) {
  if (!Object.hasOwn(values, key)) throw new PayrollFormulaError(`Không tìm thấy cột ${key}.`);
  const value = parsePayrollNumber(values[key]);
  return value.toFixed();
}

export type PayrollOutputs = { netKey: string; grossKey: string | null };

@Injectable()
export class PayrollCycleCalculationService {
  constructor(
    private readonly prisma: PrismaService, private readonly scopes: DataScopeService,
    private readonly pii: PiiCipherService, private readonly audit: AuditService,
    private readonly sources: PayrollCyclePreviewService
  ) {}

  async calculate(user: AuthenticatedUser, id: string, input: PayrollCycleCalculationDto | RecalculatePayrollRowDto, runId?: string) {
    const scope = await this.scopes.resolve(user, ["permission.payroll.manage"]);
    const manual = "segments" in input ? input : null;
    const save = manual?.save ?? true;
    // A run brings everyone up to date in one go.
    if (!runId) await this.sources.refreshSource(user, id, [input.employeeId.trim()]);
    return this.prisma.$transaction(async (tx) => {
      if (save) {
        await tx.$queryRaw`SELECT "id" FROM "PayrollCycle" WHERE "id" = ${id} FOR UPDATE`;
      }
      if (save && await tx.payrollCalculationRun.count({ where: { payrollCycleId: id, status: { in: ["queued", "running"] }, ...(runId && { id: { not: runId } }) } })) throw new ConflictException("Bảng lương đang tính toán. Hãy chờ hoàn tất.");
      const cycle = await tx.payrollCycle.findUnique({
        where: { id, deletedAt: null }, select: { status: true, pinnedTemplate: true, calculationOutputs: true, periodStart: true, periodEnd: true, application: true }
      });
      if (!cycle) throw new NotFoundException("Không tìm thấy bảng lương.");
      if (cycle.status !== "draft" || !cycle.pinnedTemplate) throw new ConflictException("Cần kỳ nháp đã gắn loại bảng lương.");
      const access = this.scopes.viaEmployee(scope);
      const employeeId = input.employeeId.trim();
      const [member, existing] = await Promise.all([
        tx.payrollCycleMember.findFirst({ where: { payrollCycleId: id, employeeId, ...access }, select: { employeeId: true } }),
        tx.payrollItem.findFirst({ where: { payrollCycleId: id, employeeId, ...access }, select: {
          id: true, updatedAt: true, currency: true, calculationCipher: true, importedDataCipher: true
        } })
      ]);
      if (!member && !existing) throw new NotFoundException("Nhân sự không thuộc kỳ hoặc ngoài phạm vi quản lý.");
      if (existing && !existing.calculationCipher) throw new ConflictException("Dòng đã có kết quả nhập tay. Giữ kết quả hiện tại.");
      const revision = existing?.updatedAt.toISOString() ?? null;
      if (save && revision !== (input.expectedRevision ?? null)) throw new ConflictException("Dòng lương vừa thay đổi. Hãy tải lại và tính lại.");
      const columns = cycle.pinnedTemplate.columns as unknown as PayrollPreviewColumnDto[];
      const prior = cycle.calculationOutputs as PayrollOutputs | null;
      const outputs = manual ? { netKey: manual.netKey, grossKey: manual.grossKey ?? null } : prior;
      let segments = manual?.segments ?? openPayrollCalculation(this.pii, existing?.calculationCipher ?? null)?.inputs;
      if (!outputs) throw new ConflictException("Chọn cột Thực lĩnh trong Nhập số liệu của nhân sự đầu tiên trước khi tính cả kỳ.");
      const automatic = (cycle.application as { source?: string } | null)?.source === "attendance";
      let sourceAudit: Prisma.InputJsonObject = {};
      if (automatic) {
        const priorInputs = segments ?? [];
        const imports = priorInputs.length > 1
          ? { importsBySegment: Object.fromEntries(priorInputs.map(segment => [segment.from ?? "", segment.importedValues])) }
          : { importedValues: priorInputs[0]?.importedValues ?? {} };
        const prepared = await this.sources.prepare(tx, user, id, { employeeId, ...imports }, save, true);
        if (prepared.inputs.length > 1 && priorInputs.length === 1 && Object.keys(priorInputs[0].formulaOverrides ?? {}).length) throw new ConflictException("Nguồn lương đã tách giai đoạn. Kiểm tra công thức sửa tay theo từng giai đoạn.");
        segments = prepared.inputs.map(segment => ({ ...segment,
          formulaOverrides: priorInputs.find(prior => prior.from === segment.from || priorInputs.length === 1)?.formulaOverrides }));
        sourceAudit = { sources: prepared.sources, salarySegments: prepared.salarySegments };
      }
      if (!segments?.length) segments = [{ systemValues: {}, importedValues: {} }];
      if (prior && (prior.netKey !== outputs.netKey || prior.grossKey !== outputs.grossKey)) {
        throw new ConflictException("Cột tổng thu nhập và thực lĩnh của kỳ đã được xác lập.");
      }
      const current = await this.withLiveValues(tx, id, employeeId, columns, segments, cycle);
      // Entering numbers by hand for the first time, or trying them out, still needs every value.
      const strict = Boolean(manual) && (!save || !existing);
      const { inputs, result, gross, net, problems } = this.evaluate(columns, outputs, current,
        await payrollEmployeeContext(tx, this.pii, id, cycle.periodEnd, columns, employeeId, this.coverage(tx, scope)), strict);
      if (!save) return { ...result, revision, net, gross };
      if (!prior) await tx.payrollCycle.update({ where: { id }, data: { calculationOutputs: outputs } });
      const data = {
        grossAmount: null, netAmount: null,
        ...sealPayrollImport(this.pii, { gross, net }, openPayrollImportData(this.pii, existing?.importedDataCipher ?? null)),
        calculationCipher: sealPayrollCalculation(this.pii, { inputs, segments: result.segments, totals: result.totals, ...(problems.length && { problems }) })
      };
      const row = existing
        ? await tx.payrollItem.update({ where: { id: existing.id }, data, select: { id: true } })
        : await tx.payrollItem.create({ data: { ...data, payrollCycleId: id, employeeId, payload: {} }, select: { id: true } });
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId, actorAccountId: user.account?.id,
        entityType: "PayrollCycle", entityId: id, action: "payroll_cycle.calculate",
        afterValue: { employeeId, itemId: row.id, source: automatic ? "attendance" : manual ? "manual" : "saved", ...sourceAudit, version: cycle.pinnedTemplate.number, segments: inputs.length,
          formulaOverrides: inputs.map((segment) => Object.keys(segment.formulaOverrides ?? {})), ...outputs,
          ...(problems.length && { failedColumns: [...new Set(problems.map(({ key }) => key))] }) }
      } });
      return { id: row.id };
    }, { isolationLevel: save ? Prisma.TransactionIsolationLevel.ReadCommitted : Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  refreshSource(user: AuthenticatedUser, id: string, employeeIds: string[]) {
    return this.sources.refreshSource(user, id, employeeIds);
  }

  async importFields(user: AuthenticatedUser, id: string, work: PayrollFieldImportRow[], mode: "values" | "notes" = "values") {
    const scope = await this.scopes.resolve(user, ["permission.payroll.manage"]);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PayrollCycle" WHERE "id" = ${id} FOR UPDATE`;
      if (!(await coversPayrollCycle(tx, id, scope, this.scopes))) {
        throw new ForbiddenException("Cần quyền quản lý toàn bộ nhân sự của kỳ.");
      }
      const cycle = await tx.payrollCycle.findUniqueOrThrow({ where: { id },
        select: { status: true, pinnedTemplate: true, calculationOutputs: true, importedColumns: true, periodEnd: true } });
      if (cycle.status !== "draft") throw new ConflictException("Chỉ import vào bảng lương chưa chốt.");
      const columns = (cycle.pinnedTemplate?.columns ?? []) as unknown as PayrollPreviewColumnDto[];
      const outputs = cycle.calculationOutputs as PayrollOutputs | null;
      const importedFields = new Set(Array.isArray(cycle.importedColumns)
        ? (cycle.importedColumns as { key: string }[]).map(({ key }) => key) : []);
      const rows = await tx.payrollItem.findMany({
        where: { payrollCycleId: id, employee: { code: { in: work.map(({ code }) => code), mode: "insensitive" } } },
        include: { employee: { select: payrollPersonSelect } }
      });
      const byCode = new Map(rows.map((row) => [row.employee.code.toUpperCase(), row]));
      if (byCode.size !== rows.length) throw new ConflictException("Bảng lương có mã nhân sự trùng khi bỏ qua chữ hoa, chữ thường.");
      const context = await payrollCycleContext(tx, this.pii, id, cycle.periodEnd, columns, this.coverage(tx, scope));
      let count = 0;
      for (const { code, line, values } of work) {
        const row = byCode.get(code);
        if (!row) throw new BadRequestException(`Hàng ${line} không khớp với dòng lương đã có kết quả trong kỳ.`);
        const snapshot = openPayrollCalculation(this.pii, row.calculationCipher);
        if (mode === "notes") {
          const notes = openPayrollFieldNotes(this.pii, row.fieldNotesCipher);
          const segments = snapshot?.inputs.length || 1;
          let changed = false;
          for (const { field, value, split, employeeVisible } of values) {
            if (!columns.some(({ key }) => key === field) &&
              !importedFields.has(field) && field !== "THUC_LINH" && field !== "TONG_THUNHAP") {
              throw new BadRequestException(`Trường ${field} tại hàng ${line} không có trong kỳ.`);
            }
            const indexes = split === "all" ? Array.from({ length: segments }, (_, index) => index)
              : [split === "first" ? 0 : segments - 1];
            for (const segment of indexes) {
              const index = notes.findIndex((note) => note.field === field && note.segment === segment);
              if (notes[index]?.text === value && notes[index]?.employeeVisible === employeeVisible) continue;
              const note = { field, segment, text: value, employeeVisible };
              if (index < 0) notes.push(note);
              else notes[index] = note;
              changed = true;
            }
          }
          if (!changed) continue;
          await tx.payrollItem.update({ where: { id: row.id }, data: { fieldNotesCipher: sealPayrollFieldNotes(this.pii, notes) } });
          count++;
          continue;
        }
        let changed = false;
        if (snapshot) {
          if (!outputs || !snapshot.inputs.length) throw new ConflictException(`Hàng ${line} chưa có cấu hình tính lương.`);
          for (const { field, split, write, value, numeric } of values) {
            const column = columns.find(({ key }) => key === field);
            if (!column || (column.source !== "formula" && column.source !== "import")) {
              throw new BadRequestException(`Trường ${field} tại hàng ${line} không cho phép nhập giá trị.`);
            }
            const input = column.inputType === "text" ? value : numeric;
            if (input === null || input.length > 120) throw new BadRequestException(`Kiểm tra giá trị ${field} tại hàng ${line}.`);
            const indexes = split === "all" ? snapshot.inputs.map((_, index) => index)
              : [split === "first" ? 0 : snapshot.inputs.length - 1];
            for (const index of indexes) {
              const segment = snapshot.inputs[index];
              if (write === "empty" && (column.source === "import" ? segment.importedValues[field] : snapshot.segments[index]?.[field])) continue;
              const target = column.source === "formula" ? (segment.formulaOverrides ??= {}) : segment.importedValues;
              if (target[field] === input) continue;
              target[field] = input;
              changed = true;
            }
          }
          if (!changed) continue;
          const { inputs, result, gross, net, problems } = this.evaluate(columns, outputs, snapshot.inputs, payrollPersonContext(context, row.employee));
          await tx.payrollItem.update({ where: { id: row.id }, data: {
            grossAmount: null, netAmount: null,
            ...sealPayrollImport(this.pii, { gross, net }, openPayrollImportData(this.pii, row.importedDataCipher)),
            calculationCipher: sealPayrollCalculation(this.pii, { inputs, segments: result.segments, totals: result.totals, ...(problems.length && { problems }) })
          } });
        } else {
          const amounts = payrollAmounts(this.pii, row);
          let gross = amounts.gross?.toFixed() ?? null;
          let net = amounts.net.toFixed();
          const data = openPayrollImportData(this.pii, row.importedDataCipher);
          for (const { field, write, value, numeric } of values) {
            if (field === "THUC_LINH" || field === "TONG_THUNHAP") {
              if (numeric === null) throw new BadRequestException(`Kiểm tra giá trị tiền tại hàng ${line}.`);
              if (field === "TONG_THUNHAP" && (write === "overwrite" || gross === null) && gross !== numeric) {
                gross = numeric;
                changed = true;
              } else if (field === "THUC_LINH" && write === "overwrite" && net !== numeric) {
                net = numeric;
                changed = true;
              }
            } else if (importedFields.has(field)) {
              if ((write === "overwrite" || !data[field]) && data[field] !== value) {
                data[field] = value;
                changed = true;
              }
            } else throw new BadRequestException(`Trường ${field} tại hàng ${line} không cho phép nhập giá trị.`);
          }
          if (!changed) continue;
          await tx.payrollItem.update({ where: { id: row.id }, data: {
            grossAmount: null, netAmount: null, ...sealPayrollImport(this.pii, { gross, net }, data)
          } });
        }
        count++;
      }
      if (count) await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId, actorAccountId: user.account?.id,
        entityType: "PayrollCycle", entityId: id, action: mode === "notes" ? "payroll_cycle.notes.import" : "payroll_cycle.fields.import",
        afterValue: { count }
      } });
      return { id, updated: count };
    }, { timeout: 30_000 });
  }

  private coverage(tx: Prisma.TransactionClient, scope: ResolvedScope) {
    return (cycleId: string) => coversPayrollCycle(tx, cycleId, scope, this.scopes);
  }

  async refreshPiecework(tx: Prisma.TransactionClient, user: AuthenticatedUser, cycleId: string, employeeId: string, columns: PayrollPreviewColumnDto[],
    outputs: PayrollOutputs | null, period: { periodStart: Date; periodEnd: Date }) {
    const row = await tx.payrollItem.findUnique({ where: { payrollCycleId_employeeId: { payrollCycleId: cycleId, employeeId } },
      select: { id: true, calculationCipher: true, importedDataCipher: true } });
    if (!row) return;
    const snapshot = openPayrollCalculation(this.pii, row.calculationCipher);
    if (!outputs || !snapshot?.inputs.length) throw new ConflictException("Dùng dòng tính theo công thức để ghi nhận sản lượng.");
    const segments = await this.withLiveValues(tx, cycleId, employeeId, columns, snapshot.inputs, period);
    const { inputs, result, gross, net, problems } = this.evaluate(columns, outputs, segments,
      await payrollEmployeeContext(tx, this.pii, cycleId, period.periodEnd, columns, employeeId,
        this.coverage(tx, await this.scopes.resolve(user, ["permission.payroll.manage"]))));
    await tx.payrollItem.update({ where: { id: row.id }, data: {
      grossAmount: null, netAmount: null,
      ...sealPayrollImport(this.pii, { gross, net }, openPayrollImportData(this.pii, row.importedDataCipher)),
      calculationCipher: sealPayrollCalculation(this.pii, { inputs, segments: result.segments, totals: result.totals, ...(problems.length && { problems }) })
    } });
  }

  private async withLiveValues(tx: Prisma.TransactionClient, id: string, employeeId: string, columns: PayrollPreviewColumnDto[],
    segments: PayrollCycleCalculationSegmentDto[], cycle: { periodStart: Date; periodEnd: Date; application?: unknown }) {
    const current = await this.withPiecework(tx, id, employeeId, columns, segments, cycle);
    if (!usesDependents(columns)) return current;
    const dependents = String(await payrollDependents(tx, employeeId, cycle));
    return current.map((segment) => ({ ...segment, systemValues: { ...segment.systemValues, [NUMBER_DEPENDENT]: dependents } }));
  }

  private async withPiecework(tx: Prisma.TransactionClient, id: string, employeeId: string, columns: PayrollPreviewColumnDto[],
    segments: PayrollCycleCalculationSegmentDto[], cycle: { periodStart: Date; periodEnd: Date;application?:unknown }) {
    if (!usesPiecework(columns)) return segments;
    const source=payrollTemplateSource(cycle.application);
    const ranges = calculationWorkRanges(segments, { from: source?.from??dayKey(cycle.periodStart), to: source?.to??dayKey(cycle.periodEnd) });
    const amounts = await pieceworkTotals(tx, id, employeeId, ranges);
    return segments.map((segment, index) => ({
      ...segment, ...ranges[index], systemValues: { ...segment.systemValues, [PIECEWORK_AMOUNT]: amounts[index] }
    }));
  }

  private evaluate(columns: PayrollPreviewColumnDto[], outputs: PayrollOutputs, segments: PayrollCycleCalculationSegmentDto[], context: PayrollRowContext, strict = false) {
    if (outputs.netKey === outputs.grossKey ||
      [outputs.netKey, outputs.grossKey].some((key) => key && !columns.some((column) => column.key === key && column.inputType !== "text"))) {
      throw new BadRequestException("Chọn cột số hợp lệ cho thực lĩnh và tổng thu nhập.");
    }
    const inputs = this.inputs(columns, segments);
    const problems: PayrollFormulaProblem[] = [];
    try {
      const result = previewPayrollTemplate({ columns, segments: inputs }, inputs.map((segment) => segment.formulaOverrides ?? {}), context, strict ? undefined : problems);
      const gross = outputs.grossKey ? amount(result.totals, outputs.grossKey) : null;
      return { inputs, result, problems, gross, net: amount(result.totals, outputs.netKey) };
    } catch (error) {
      if (!(error instanceof PayrollFormulaError)) throw error;
      throw new BadRequestException(error.message);
    }
  }

  private inputs(columns: PayrollPreviewColumnDto[], segments: PayrollCycleCalculationSegmentDto[]) {
    const system = payrollSystemKeys(columns);
    const imported = new Set(columns.flatMap(({ source, key }) => source === "import" ? [key] : []));
    const formulas = new Set(columns.flatMap(({ source, key }) => source === "formula" ? [key] : []));
    return segments.map(({ systemValues, importedValues, formulaOverrides, from, to }) => {
      if (formulaOverrides && Object.keys(formulaOverrides).some((key) => !formulas.has(key))) {
        throw new BadRequestException("Chỉ có thể ghi đè cột công thức.");
      }
      return {
        systemValues: pickInputs(systemValues, system), importedValues: pickInputs(importedValues, imported),
        ...(from && to && { from, to }),
        ...(formulaOverrides && { formulaOverrides: pickInputs(formulaOverrides, formulas) })
      };
    });
  }
}
