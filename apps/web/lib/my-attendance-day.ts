import type { RequestStatus } from "./request-format";

export type MyAttendanceDay = {
  date: string;
  punches: { time: string; source: string; device: string | null; location: string | null }[];
  requests: { id: string; type: string; status: RequestStatus; windows: { from: string | null; to: string | null }[] }[];
};

export type MyAttendanceDayResult = { ok: true; data: MyAttendanceDay } | { ok: false; error: string };

export async function readMyAttendanceDay(date: string, signal: AbortSignal): Promise<MyAttendanceDayResult> {
  const error = "Không tải được chốt công và đơn từ của ngày này. Vui lòng mở lại ô công.";
  try {
    const response = await fetch(`/api/attendance/my-day?${new URLSearchParams({ date })}`, {
      cache: "no-store", credentials: "same-origin", redirect: "error", signal
    });
    if (response.status === 401) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục." };
    if (!response.ok) return { ok: false, error };
    const day = await response.json();
    if (day?.date !== date || !Array.isArray(day.punches) || !Array.isArray(day.requests)) return { ok: false, error };
    return { ok: true, data: day };
  } catch {
    return { ok: false, error };
  }
}

const SOURCES: Record<string, string> = { machine: "máy", web: "web", app: "app", hand: "tay" };

const punchClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh", hourCycle: "h23",
  day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"
});

// "14:24:52, 29/12/26" and "Mã máy: VP — (máy)", as 1Office writes a punch.
export function punchLine({ time, source, device, location }: MyAttendanceDay["punches"][number]) {
  const parts = Object.fromEntries(punchClock.formatToParts(new Date(time)).map(part => [part.type, part.value]));
  const kind = `(${SOURCES[source] ?? source})`;
  const name = source === "machine" ? device : location ?? device;
  const place = name ? `${source === "machine" ? "Mã máy" : location ? "Địa điểm" : "Thiết bị"}: ${name} — ${kind}` : kind;
  return { at: `${parts.hour}:${parts.minute}:${parts.second}, ${parts.day}/${parts.month}/${parts.year}`, place };
}

// "08:00 - 13:00", or "Từ 08:00" when only one side was asked for.
export function requestHours(windows: MyAttendanceDay["requests"][number]["windows"]) {
  return windows.map(({ from, to }) => from && to ? `${from} - ${to}` : from ? `Vào ${from}` : to ? `Ra ${to}` : "").filter(Boolean).join(", ");
}
