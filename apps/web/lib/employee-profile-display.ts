// The employee picker receives only active levels and no management metadata.
export function educationLevelNames(items: readonly { name: string; sortOrder?: number; active?: boolean }[]) {
  return items
    .filter(item => item.active !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name, "vi"))
    .map(item => item.name);
}

export function employeeLoginLabel(employee: { accountUsername?: string | null; accountEmail?: string | null }) {
  return employee.accountUsername?.trim() || employee.accountEmail?.trim() || "--";
}

type Profile = {
  profileData?: Record<string, unknown> | null;
  employeeType?: string | null;
  positionId?: string | null;
  positionName?: string | null;
  title?: string | null;
  jobTitleId?: string | null;
  jobTitleName?: string | null;
};

export function employeePositionLabel(employee: Profile) {
  return employee.positionName?.trim() || "--";
}

export function employeeJobTitleLabel(employee: Profile) {
  // The API also generates title from the position. Only use free text without either catalog.
  if (employee.jobTitleName?.trim()) return employee.jobTitleName.trim();
  if (employee.jobTitleId || employee.positionId || employee.positionName?.trim()) return "--";
  return employee.title?.trim() || "--";
}

const employeeTypes = new Map([
  ["official", "Nhân viên chính thức"],
  ["probation", "Thử việc"],
  ["parttime", "Parttime"],
  ["collaborator", "Cộng tác viên"]
]);

export const employeeTypeOptions = Array.from(employeeTypes, ([value, label]) => ({ value, label }));

export function employeeEditorTypeOptions(value: string | null | undefined) {
  return value && !employeeTypes.has(value)
    ? [{ value, label: value }, ...employeeTypeOptions]
    : employeeTypeOptions;
}

export function isProbationEmployee(employee: { status?: string; employeeType?: string | null }) {
  const type = employee.employeeType?.trim().toLowerCase() ?? "";
  return employee.status === "onboarding" || type === "probation" || type.includes("thử");
}

export function employeeTypeLabel(employee?: Profile) {
  const legacy = employee?.profileData?.laborType;
  const value = employee?.employeeType?.trim() || (typeof legacy === "string" && legacy.trim());
  return value ? employeeTypes.get(value) ?? value : "--";
}

export function employeeRankLabel(
  employee: Profile | undefined,
  levels: readonly { id: string; name: string }[],
  legacyTitles: readonly { id: string; name: string }[] = []
) {
  const id = employee?.profileData?.contractRankId;
  if (typeof id !== "string" || !id) return "--";
  // Older forms saved a job title ID as the rank. Never infer a rank for an unset field.
  return levels.find(item => item.id === id)?.name
    ?? legacyTitles.find(item => item.id === id)?.name
    ?? (id === employee?.jobTitleId ? employee.jobTitleName : null)
    ?? "--";
}

export function employeeGenderLabel(gender: unknown) {
  if (gender === "female") return "Nữ";
  if (gender === "male") return "Nam";
  if (gender === "other") return "Khác";
  return typeof gender === "string" && gender.trim() ? gender : "--";
}
