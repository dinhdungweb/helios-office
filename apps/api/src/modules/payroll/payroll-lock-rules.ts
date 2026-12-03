import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsObject, IsString, IsUUID, Matches, MaxLength, ValidateNested } from "class-validator";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PayrollDecimal } from "./payroll-expression";
import { openPayrollCalculation, type PayrollCalculationSnapshot } from "./payroll-money";
import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";

export const payrollLockRulesKey = "payroll.lock-rules";
const comparisons = ["<", "<=", "=", "<>", ">=", ">"] as const;

class Condition {
  @IsString() @Matches(/^[A-Z][A-Z0-9_]{0,39}$/) key!: string;
  @IsIn(comparisons) op!: (typeof comparisons)[number];
  @IsString() @Matches(/^-?\d{1,20}(?:\.\d{1,10})?$/) value!: string;
}

class ConditionGroup {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(12) @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => Condition)
  conditions!: Condition[];
}

export class PayrollLockRuleDto {
  @IsString() @Matches(/\S/) @MaxLength(120) name!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ArrayUnique() @IsUUID("all", { each: true }) templateIds!: string[];
  @IsIn(["block", "warning"]) mode!: "block" | "warning";
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(8) @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => ConditionGroup)
  groups!: ConditionGroup[];
}

export type PayrollLockRule = PayrollLockRuleDto & { id: string };

export async function readPayrollLockRules(tx: Pick<Prisma.TransactionClient, "adminSetting">): Promise<PayrollLockRule[]> {
  const row = await tx.adminSetting.findUnique({ where: { key: payrollLockRulesKey }, select: { payload: true } });
  return Array.isArray(row?.payload) ? row.payload as unknown as PayrollLockRule[] : [];
}

export async function lockRuleTemplates(tx: Pick<Prisma.TransactionClient, "payrollTemplateVersion">) {
  const rows = await tx.payrollTemplateVersion.findMany({ where: { template: { archivedAt: null } },
    orderBy: [{ templateId: "asc" }, { number: "desc" }], distinct: ["templateId"],
    select: { templateId: true, name: true, columns: true } });
  return rows.map(({ templateId, name, columns }) => ({ id: templateId, name, columns: (columns as unknown as PayrollPreviewColumnDto[])
    .filter(({ inputType }) => inputType !== "text").map(({ key, label }) => ({ key, label })) }));
}

export async function validatePayrollLockRule(tx: Prisma.TransactionClient, input: PayrollLockRuleDto) {
  const templates = (await lockRuleTemplates(tx)).filter(({ id }) => input.templateIds.includes(id));
  if (templates.length !== input.templateIds.length || input.groups.some(({ conditions }) => conditions.some(({ key }) =>
    !templates.every(({ columns }) => columns.some((column) => column.key === key))))) {
    throw new BadRequestException("Điều kiện phải dùng cột số có trong toàn bộ loại bảng lương đã chọn.");
  }
}

function matches(condition: Condition, values: Record<string, string>) {
  const value = values[condition.key];
  if (typeof value !== "string" || !/^-?\d+(?:\.\d+)?$/.test(value)) return false;
  const diff = new PayrollDecimal(value).comparedTo(condition.value);
  const results = { "<": diff < 0, "<=": diff <= 0, "=": diff === 0, "<>": diff !== 0, ">=": diff >= 0, ">": diff > 0 };
  return results[condition.op];
}

export async function checkPayrollLockRules(tx: Prisma.TransactionClient, pii: PiiCipherService, id: string, reason?: string): Promise<Prisma.InputJsonObject> {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtext(${payrollLockRulesKey}))::text`;
  const rules = await readPayrollLockRules(tx);
  if (!rules.length) return {};
  const cycle = await tx.payrollCycle.findUniqueOrThrow({ where: { id }, select: { templateId: true } });
  const applicable = rules.filter(({ templateIds }) => cycle.templateId && templateIds.includes(cycle.templateId));
  if (!applicable.length) return {};
  const items = await tx.payrollItem.findMany({ where: { payrollCycleId: id }, select: { calculationCipher: true } });
  const results = items.map((item) => openPayrollCalculation(pii, item.calculationCipher)).filter((item): item is PayrollCalculationSnapshot => item !== null)
    .map(({ totals }) => totals);
  if (results.length !== items.length) throw new ConflictException("Cần tính lương cho tất cả nhân sự để kiểm tra cảnh báo trước khi chốt.");
  const keys = new Set(applicable.flatMap(({ groups }) => groups.flatMap(({ conditions }) => conditions.map(({ key }) => key))));
  if (results.some((values) => [...keys].some((key) => !Object.hasOwn(values, key)))) {
    throw new ConflictException("Dòng lương thiếu cột dùng để kiểm tra cảnh báo. Kiểm tra lại phiên bản mẫu và quy tắc chốt.");
  }
  const hits = applicable.filter(({ groups }) => results.some((values) => groups.some(({ conditions }) => conditions.every((condition) => matches(condition, values)))));
  const blocked = hits.filter(({ mode }) => mode === "block");
  if (blocked.length) throw new ConflictException(`Chặn chốt theo quy tắc: ${blocked.map(({ name }) => name).join(", ")}.`);
  if (hits.length && !reason?.trim()) throw new ConflictException({ code: "payroll_lock_warning", statusCode: 409,
    message: `Cảnh báo: ${hits.map(({ name }) => name).join(", ")}. Nhập lý do để tiếp tục chốt.` });
  return hits.length ? { warningRuleIds: hits.map(({ id: ruleId }) => ruleId), warningReason: reason!.trim() } : {};
}
