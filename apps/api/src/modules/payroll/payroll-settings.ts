import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { AuthenticatedUser } from "../auth/auth.types";

export const payrollSettingsKey = "payroll.general";

export type PayrollCodePolicy = { pattern: string; next: number; allowManual: boolean };
export type PayrollSettings = {
  unlockDays: number | null;
  payslipMonths: number | null;
  showPayslipSegments: boolean;
  allowDraftPayslip: boolean;
  useApprovalWorkflow: boolean;
  payslipFeedbackDays: number | null;
  includeSecondaryEmployees: boolean;
  templateCode: PayrollCodePolicy;
  productCode: PayrollCodePolicy;
};

const defaultCode = { pattern: "BL_{count,4}", next: 1, allowManual: true };
const tokens = /\{(count(?:,[1-9])?|user_(?:person|department|branch|company)_code|date,"[dmyY_/-]{1,20}")\}/g;
const templateIdentifier = /^[A-Z][A-Z0-9_]{0,39}$/;
const productIdentifier = /^[A-Z0-9][A-Z0-9_]{0,39}$/;

export async function readPayrollSettings(db: Pick<Prisma.TransactionClient, "adminSetting">): Promise<PayrollSettings> {
  const setting = await db.adminSetting.findUnique({ where: { key: payrollSettingsKey }, select: { payload: true } });
  const value = setting?.payload as Partial<PayrollSettings> | null | undefined;
  return {
    unlockDays: value?.unlockDays ?? null,
    payslipMonths: value?.payslipMonths ?? null,
    showPayslipSegments: value?.showPayslipSegments === true,
    allowDraftPayslip: value?.allowDraftPayslip === true,
    useApprovalWorkflow: value?.useApprovalWorkflow === true,
    payslipFeedbackDays: value?.payslipFeedbackDays ?? null,
    includeSecondaryEmployees: value?.includeSecondaryEmployees === true,
    templateCode: value?.templateCode ?? defaultCode,
    productCode: value?.productCode ?? { pattern: "{count}", next: 1, allowManual: true }
  };
}

export async function readPayrollUnlockDays(db: Pick<Prisma.TransactionClient, "adminSetting">) {
  return (await readPayrollSettings(db)).unlockDays;
}

export async function lockPayrollSettings(tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${payrollSettingsKey}))::text`;
}

export function writePayrollSettings(tx: Prisma.TransactionClient, payload: PayrollSettings) {
  const key = payrollSettingsKey;
  return tx.adminSetting.upsert({ where: { key }, update: { payload }, create: {
    key, tier: "module", module: "payroll", category: "Bảng lương", title: "Cài đặt bảng lương",
    summary: "Cấu hình mã mẫu, phiếu lương và thời hạn bỏ chốt.", status: "configured", owner: "HCNS", controls: [], payload
  } });
}

export function validatePayrollCodePattern(pattern: string, identifier = templateIdentifier) {
  const sample = pattern.replace(tokens, "X").toUpperCase().replace(/-/g, "_");
  if (!identifier.test(sample)) throw new BadRequestException("Cấu trúc mã có từ khóa sai hoặc ký tự không hợp lệ.");
}

export function validatePayrollProductCodePattern(pattern: string) { validatePayrollCodePattern(pattern, productIdentifier); }

async function creatorCodes(tx: Prisma.TransactionClient, user: AuthenticatedUser, pattern: string) {
  const codes: Record<string, string> = {};
  if (!pattern.includes("{user_")) return codes;
  const employee = user.account?.employeeId ? await tx.employee.findUnique({ where: { id: user.account.employeeId },
    select: { code: true, departmentId: true } }) : null;
  if (employee) codes.user_person_code = employee.code;
  const visited = new Set<string>();
  let id = employee?.departmentId ?? null;
  while (id && !visited.has(id)) {
    visited.add(id);
    const department = await tx.department.findUnique({ where: { id }, select: { code: true, parentId: true, permissionStructure: true } });
    if (!department) break;
    codes.user_department_code ??= department.code;
    if (department.permissionStructure === "branch") codes.user_branch_code ??= department.code;
    if (department.permissionStructure === "company") codes.user_company_code ??= department.code;
    id = department.parentId;
  }
  return codes;
}

const codeDate = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

export async function identifyPayrollTemplate(tx: Prisma.TransactionClient, user: AuthenticatedUser, requested?: string) {
  return identifyPayrollCode(tx, user, "templateCode", requested);
}

export async function identifyPayrollProduct(tx: Prisma.TransactionClient, user: AuthenticatedUser, requested?: string) {
  return identifyPayrollCode(tx, user, "productCode", requested);
}

async function identifyPayrollCode(tx: Prisma.TransactionClient, user: AuthenticatedUser, key: "templateCode" | "productCode", requested?: string) {
  await lockPayrollSettings(tx);
  const settings = await readPayrollSettings(tx);
  const policy = settings[key];
  if (requested) {
    const identifier = key === "templateCode" ? templateIdentifier : productIdentifier;
    if (!policy.allowManual) throw new BadRequestException("Mã được tạo tự động theo cài đặt.");
    const code = requested.toUpperCase();
    if (!identifier.test(code)) throw new BadRequestException("Mã đã nhập không hợp lệ.");
    return code;
  }

  const { code, number } = await nextPayrollCode(tx, user, key, policy);
  await writePayrollSettings(tx, { ...settings, [key]: { ...policy, next: number + 1 } });
  return code;
}

// Shown on the create form. The counter only moves when a template is saved, so two people may see the same suggestion.
export async function suggestPayrollTemplateCode(db: Prisma.TransactionClient, user: AuthenticatedUser, policy: PayrollCodePolicy) {
  try {
    return (await nextPayrollCode(db, user, "templateCode", policy)).code;
  } catch (error) {
    if (error instanceof BadRequestException || error instanceof ConflictException) return null;
    throw error;
  }
}

async function nextPayrollCode(tx: Prisma.TransactionClient, user: AuthenticatedUser, key: "templateCode" | "productCode", policy: PayrollCodePolicy) {
  const identifier = key === "templateCode" ? templateIdentifier : productIdentifier;
  const context = await creatorCodes(tx, user, policy.pattern);
  const date = Object.fromEntries(codeDate.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  for (let attempt = 0; attempt < 100; attempt++) {
    const number = policy.next + attempt;
    if (number >= 2_000_000_000) throw new ConflictException("Bộ đếm đã hết. Cập nhật lại cấu hình mã tự sinh.");
    const raw = policy.pattern.replace(tokens, (_, token: string) => {
      if (token.startsWith("count")) return String(number).padStart(Number(token.split(",")[1] ?? 0), "0");
      if (token.startsWith("date,")) {
        const fields: Record<string, string> = { d: date.day, m: date.month, Y: date.year, y: date.year.slice(-2) };
        return token.slice(6, -1).replace(/[dmyY]/g, (field) => fields[field]);
      }
      const code = context[token];
      if (!code) throw new BadRequestException(`Hồ sơ người tạo chưa có dữ liệu cho từ khóa {${token}}.`);
      return code;
    });
    const suffix = attempt && !policy.pattern.includes("{count") ? `_${number}` : "";
    const code = (raw + suffix).toUpperCase().replace(/[-/]/g, "_");
    if (!identifier.test(code)) throw new BadRequestException("Mã tự sinh sau khi thay từ khóa phải có tối đa 40 ký tự hợp lệ.");
    const existing = key === "templateCode" ? await tx.payrollTemplate.findUnique({ where: { code }, select: { id: true } })
      : await tx.payrollProduct.findUnique({ where: { code }, select: { id: true } });
    if (!existing) return { code, number };
  }
  throw new ConflictException("Không tìm được mã chưa sử dụng.");
}
