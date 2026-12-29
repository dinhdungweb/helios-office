// AT-01: a tab may stay open across releases. Poll a stable URL, never a Server Action.
export async function attendanceReportChanged(
  id: string, month: string, page: number, q: string, version: string, signal: AbortSignal
) {
  const params = new URLSearchParams({ id, month, page: String(page), q });
  const response = await fetch(`/api/attendance/report-version?${params}`, {
    cache: "no-store",
    credentials: "same-origin",
    redirect: "error",
    signal,
  });
  if (!response.ok) return false;
  const data = await response.json();
  // A null version means the period was locked. Refresh once to unmount polling.
  return data?.version === null || (typeof data?.version === "string" && data.version !== version);
}
