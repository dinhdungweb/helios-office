import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

// WF-13: Trial's "Cài đặt quy trình" (Công việc › Cài đặt đối tượng › Quy trình).
export const workflowSettingsKey = "workflow.process";

export type WorkflowCodePolicy = { enabled: boolean; pattern: string; next: number; allowManual: boolean };
export type WorkflowSettings = {
  /** Employees who may create templates besides system administrators. */
  creatorIds: string[];
  code: WorkflowCodePolicy;
  /** Stored as Trial shows it; it takes effect with Trình và ký (WF-11). */
  allowRevokeSigning: boolean;
};

export const WORKFLOW_DEFAULT_CODE: WorkflowCodePolicy = { enabled: false, pattern: "QT{count,5}", next: 1, allowManual: false };
const tokens = /\{(count(?:,[1-9])?|process_code|process_count(?:,[1-9])?|user_(?:person|department|branch|company)_code|date,"[dmyY_/.-]{1,20}")\}/g;
const codeShape = /^[\p{L}\p{N}_./-]{1,60}$/u;
const MAX_COUNTER = 2_000_000_000;

type Db = Pick<Prisma.TransactionClient, "adminSetting">;

export async function readWorkflowSettings(db: Db): Promise<WorkflowSettings> {
  const row = await db.adminSetting.findUnique({ where: { key: workflowSettingsKey }, select: { payload: true } });
  const value = (row?.payload ?? null) as Partial<WorkflowSettings> | null;
  const code = { ...WORKFLOW_DEFAULT_CODE, ...(value?.code ?? {}) };
  return {
    creatorIds: Array.isArray(value?.creatorIds) ? value.creatorIds.filter((id): id is string => typeof id === "string") : [],
    code,
    allowRevokeSigning: value?.allowRevokeSigning === true
  };
}

export function validateWorkflowCodePattern(pattern: string) {
  const trimmed = pattern.trim();
  if (!trimmed) throw new BadRequestException("Nhập cấu trúc mã.");
  if (trimmed.length > 60) throw new BadRequestException("Cấu trúc mã tối đa 60 ký tự.");
  if (/\{[^}]*\}/.test(trimmed.replace(tokens, ""))) throw new BadRequestException("Cấu trúc mã có từ khóa không hợp lệ.");
  if (!codeShape.test(trimmed.replace(tokens, "X"))) throw new BadRequestException("Cấu trúc mã có ký tự không hợp lệ.");
  return trimmed;
}

export function writeWorkflowSettings(tx: Prisma.TransactionClient, payload: WorkflowSettings) {
  const key = workflowSettingsKey;
  const json = payload as unknown as Prisma.InputJsonValue;
  return tx.adminSetting.upsert({
    where: { key },
    update: { payload: json, status: "configured" },
    create: {
      key, tier: "module", module: "workflow", category: "Quy trình", title: "Cài đặt quy trình",
      summary: "Người được tạo quy trình mẫu và mã công việc quy trình.", status: "configured", owner: "Quản trị", controls: [], payload: json
    }
  });
}

export async function lockWorkflowSettings(tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${workflowSettingsKey}))::text`;
}

const codeDate = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

// Codes of the creator for {user_*_code}: the person, then the nearest department, branch and company up the tree.
async function creatorCodes(tx: Prisma.TransactionClient, employeeId: string | null, pattern: string) {
  const codes: Record<string, string> = {};
  if (!pattern.includes("{user_") || !employeeId) return codes;
  const employee = await tx.employee.findUnique({ where: { id: employeeId }, select: { code: true, departmentId: true } });
  if (employee) codes.user_person_code = employee.code;
  const visited = new Set<string>();
  let id = employee?.departmentId ?? null;
  while (id && !visited.has(id)) {
    visited.add(id);
    const department = await tx.department.findUnique({ where: { id }, select: { code: true, parentId: true, permissionStructure: true } });
    if (!department) break;
    if (department.code) codes.user_department_code ??= department.code;
    if (department.permissionStructure === "branch" && department.code) codes.user_branch_code ??= department.code;
    if (department.permissionStructure === "company" && department.code) codes.user_company_code ??= department.code;
    id = department.parentId;
  }
  return codes;
}

/**
 * The code of a new process. Off: QT + the row number (WF-05). On: the configured structure with its own
 * counter, or the code typed in when "Cho phép chỉnh sửa" is on. Runs inside the creating transaction.
 */
export async function identifyWorkflowRun(tx: Prisma.TransactionClient, input: {
  requested?: string | null; codeNumber: number; employeeId: string | null; template: { id: string; code: string | null };
}) {
  await lockWorkflowSettings(tx);
  const settings = await readWorkflowSettings(tx);
  const policy = settings.code;
  const requested = input.requested?.trim();
  if (requested) {
    if (!policy.enabled || !policy.allowManual) throw new BadRequestException("Mã công việc được tạo tự động theo cài đặt.");
    if (!codeShape.test(requested)) throw new BadRequestException("Mã công việc tối đa 60 ký tự, gồm chữ, số và _ . / -");
    if (await tx.workflowRun.findFirst({ where: { code: requested }, select: { id: true } })) throw new ConflictException(`Mã công việc ${requested} đã được dùng.`);
    return requested;
  }
  if (!policy.enabled) return `QT${String(input.codeNumber).padStart(5, "0")}`;

  const context = await creatorCodes(tx, input.employeeId, policy.pattern);
  const processCount = policy.pattern.includes("{process_count")
    ? await tx.workflowRun.count({ where: { templateId: input.template.id, code: { not: { startsWith: "tmp-" } } } }) + 1
    : 0;
  const date = Object.fromEntries(codeDate.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  for (let attempt = 0; attempt < 100; attempt++) {
    const number = policy.next + attempt;
    if (number >= MAX_COUNTER) throw new ConflictException("Bộ đếm đã hết. Cập nhật lại cài đặt mã công việc.");
    const raw = policy.pattern.replace(tokens, (_, token: string) => {
      const width = Number(token.split(",")[1] ?? 0);
      if (token.startsWith("count")) return String(number).padStart(width, "0");
      if (token.startsWith("process_count")) return String(processCount + attempt).padStart(width, "0");
      if (token === "process_code") {
        if (!input.template.code) throw new BadRequestException("Quy trình mẫu chưa có mã nên không dùng được {process_code}.");
        return input.template.code;
      }
      if (token.startsWith("date,")) {
        const fields: Record<string, string> = { d: date.day, m: date.month, Y: date.year, y: date.year.slice(-2) };
        return token.slice(6, -1).replace(/[dmyY]/g, (field) => fields[field]);
      }
      const code = context[token];
      if (!code) throw new BadRequestException(`Hồ sơ người tạo chưa có dữ liệu cho từ khóa {${token}}.`);
      return code;
    });
    const counted = /\{(count|process_count)/.test(policy.pattern);
    const code = attempt && !counted ? `${raw}_${attempt}` : raw;
    if (!codeShape.test(code)) throw new BadRequestException("Mã tự sinh sau khi thay từ khóa phải có tối đa 60 ký tự hợp lệ.");
    if (await tx.workflowRun.findFirst({ where: { code }, select: { id: true } })) continue;
    await writeWorkflowSettings(tx, { ...settings, code: { ...policy, next: number + 1 } });
    return code;
  }
  throw new ConflictException("Không tìm được mã công việc chưa sử dụng.");
}
