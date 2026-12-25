export const warningsPath = "/apps/workflow-warnings-warning";
export type Choice = { id: string; name: string };
export type Choices = Record<string, Choice[]>;
export type Criterion = { fn?: string; field: string; op: string; values: string[]; offset: number; unit: string };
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
