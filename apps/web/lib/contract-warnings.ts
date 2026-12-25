export const warningsPath = "/apps/workflow-warnings-warning";
export function warningAccess(account?: { adminRole: string; effectivePermissionKeys: string[] } | null) {
  const has = (action: string) => !!account?.effectivePermissionKeys?.includes("permission.automation-alerts." + action);
  const admin = account?.adminRole === "system_admin";
  const manage = admin || has("manage");
  return { admin, manage, view: manage || has("view"), create: manage || has("create") };
}
export type Choice = { id: string; name: string };
export type Choices = Record<string, Choice[]>;
export type Term = { sign: string; value: string; fn?: string; unit?: string; until?: string };
export type Criterion = {
  formulas?: { terms: Term[] }[];
  fn?: string;
  field: string;
  op: string;
  values: string[];
  offset: number;
  unit: string;
};
export type RouteMessage = { recipients: string[]; body: string };
export type WarningSetting = {
  groups: { all: Criterion[] }[];
  color: string;
  background: string;
  inApp: RouteMessage;
  email: RouteMessage;
};
export type WarningInput = {
  title: string;
  description: string;
  from: string;
  until: string;
  settings: WarningSetting[];
  version?: string;
};
export type WarningRecord = WarningInput & { id: string; version: string; editor: string; scannedAt: string | null };
export type WarningResult = { id: string; title: string; matches: { id: string; color: string; background: string }[] };
export type WarningStyle = { color?: string; backgroundColor?: string; title: string };
