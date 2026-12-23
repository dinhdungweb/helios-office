import type { EmployeeRecords } from "./employee-records";

export function resumeEmail(data?: Record<string, unknown> | null, account?: string | null) {
  for (const value of [data?.email, data?.personalEmail, account]) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "--";
}

// Same completed-month and two-stage rounding as attendance/profileCurrentExperience.
export function resumeExperience(previous: unknown, start: string, today: string) {
  const raw = previous == null ? "" : String(previous).trim();
  const valid = (s: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
  if (!valid(start) || !valid(today) || (raw && !/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw))) return "--";
  const [y, m, d] = start.split("-").map(Number);
  const [year, month, day] = today.split("-").map(Number);
  const months = Math.max(0, (year - y) * 12 + month - m - Number(day < d));
  const total = Number(raw) + Math.round((months / 12) * 10) / 10;
  return Number.isFinite(total) ? String(Number(total.toFixed(1))) : "--";
}

export function resumeImages(records: EmployeeRecords) {
  if (!records.permissions.canView || !records.permissions.canViewSensitive) return [];
  const docs = records.identity.documents;
  return [
    ["national_id", "frontFileId", "identityFrontImage", "Ảnh CC/CCCD/CMND mặt trước"],
    ["national_id", "backFileId", "identityBackImage", "Ảnh CC/CCCD/CMND mặt sau"],
    ["passport", "frontFileId", "passportImage", "Ảnh hộ chiếu"],
  ].map(([kind, key, field, label]) => ({
    label,
    field,
    files: [
      ...new Set(
        docs
          .filter((doc) => doc.kind === kind)
          .flatMap((doc) => {
            const id = key === "frontFileId" ? doc.frontFileId : doc.backFileId;
            return id ? ["/api/files/" + encodeURIComponent(id)] : [];
          }),
      ),
    ],
  }));
}

export function studyMonth(date?: string | null) {
  if (!date) return "";
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(5, 7) + "/" + date.slice(0, 4) : date;
}

export function studyDate(input: string, initial?: string) {
  if (initial && studyMonth(initial) === input) return initial;
  if (!/^(0[1-9]|1[0-2])\/(19\d\d|20\d\d|2100)$/.test(input)) return input;
  return input.slice(3) + "-" + input.slice(0, 2) + "-01";
}
