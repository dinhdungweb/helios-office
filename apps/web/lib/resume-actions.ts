"use server";

import { getSessionAccessToken } from "@/lib/auth-session";
import { getWorkHistory } from "@/lib/work-history-api";
import { getEmploymentStatusAction } from "@/lib/employee-employment-actions";
import { getApiBaseUrl } from "@/lib/api-base";
import { getEmployeeRecords } from "@/lib/employee-records-api";

const valid = (id: string) => typeof id === "string" && /^[\w-]+$/.test(id);

export async function loadResumeRecords(id: string) {
  if (!valid(id)) return { ok: false as const, error: "Mã hồ sơ không hợp lệ." };
  return getEmployeeRecords(id);
}

export async function workChoices(id: string) {
  if (!valid(id)) throw new Error("Mã hồ sơ không hợp lệ.");
  const token = await getSessionAccessToken();
  async function options(path: string): Promise<string[]> {
    if (!token) return [];
    try {
      const res = await fetch(getApiBaseUrl() + path, {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      if (!res.ok) return [];
      const rows: Array<{ name: string }> = await res.json();
      return [...new Set(rows.map((row) => row.name).filter(Boolean))];
    } catch {
      return [];
    }
  }
  const [[department, position, title, level], history, employment] = await Promise.all([
    Promise.all(["/departments", "/job-positions", "/job-titles", "/job-levels"].map(options)),
    getWorkHistory(id),
    getEmploymentStatusAction(id),
  ]);
  return {
    options: {
      department,
      position,
      title,
      level,
      status: employment.ok ? employment.data.statuses.map((s) => s.label) : [],
      reason: employment.ok ? employment.data.reasons.filter((r) => r.active).map((r) => r.name) : [],
    },
    history: history.ok
      ? history.data.entries.filter((e) =>
          ["manual", "hire", "transfer", "promotion", "termination", "title_change"].includes(e.kind),
        )
      : null,
  };
}

type WorkLine = { effectiveDate: string; title: string; note: string; details: Record<string, string> };
export async function saveResumeAction(id: string, change: WorkLine) {
  if (!valid(id)) return "Mã hồ sơ không hợp lệ.";
  const token = await getSessionAccessToken();
  if (!token) return "Vui lòng đăng nhập lại.";
  const body = {
    effectiveDate: change.effectiveDate,
    title: change.title,
    note: change.note,
    details: change.details,
  };
  const res = await fetch(getApiBaseUrl() + "/employees/" + id + "/work-history", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(body),
  });
  if (res.ok) return null;
  if (res.status >= 500) throw new Error("Không xác nhận được kết quả.");
  const message = (await res.json().catch(() => null))?.message;
  return typeof message === "string"
    ? message
    : "Không lưu được. Vui lòng kiểm tra dữ liệu và quyền cập nhật.";
}
