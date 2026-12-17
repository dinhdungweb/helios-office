import type { Prisma } from "@prisma/client";

export const overtimeRulesKey = "requests.overtime_rules";
// 1Office "Đơn làm thêm yêu cầu chốt": the first two only set the default of the "Chốt" field.
export const overtimePunchModes = ["default_yes", "default_no", "always", "never", "by_reason"] as const;
export type OvertimePunchMode = (typeof overtimePunchModes)[number];
export type OvertimeRules = { punchMode: OvertimePunchMode; reasonRequired: boolean };
export const defaultOvertimeRules: OvertimeRules = { punchMode: "default_no", reasonRequired: false };

export async function readOvertimeRules(db: Pick<Prisma.TransactionClient, "adminSetting">): Promise<OvertimeRules> {
  const saved = (await db.adminSetting.findUnique({ where: { key: overtimeRulesKey }, select: { payload: true } }))?.payload as Partial<OvertimeRules> | null | undefined;
  return {
    punchMode: overtimePunchModes.find(mode => mode === saved?.punchMode) ?? defaultOvertimeRules.punchMode,
    reasonRequired: saved?.reasonRequired === true
  };
}

export function needsOvertimeReason(rules: OvertimeRules) {
  return rules.reasonRequired || rules.punchMode === "by_reason";
}

export function overtimePunchesRequired(mode: OvertimePunchMode, reason: { requiredPunches: boolean } | undefined, requested?: boolean) {
  if (mode === "always") return true;
  if (mode === "never") return false;
  if (mode === "by_reason") return reason?.requiredPunches ?? false;
  return reason?.requiredPunches || (requested ?? mode === "default_yes");
}
