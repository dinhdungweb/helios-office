"use server";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export async function assignRoles(employeeId: string, form: FormData) {
  const token = await getSessionAccessToken();
  if (!token) return "Phiên đăng nhập đã hết hạn.";
  const rows = form.getAll("row").map((id) => {
    const field = (key: string) => String(form.get(id + "-" + key) ?? "");
    return {
      employeeId,
      departmentId: field("departmentId"),
      positionId: field("positionId"),
      jobTitleId: field("jobTitleId"),
      managementScope: field("managementScope"),
      startsOn: field("startsOn"),
      endsOn: field("endsOn") || undefined,
    };
  });
  if (!rows.length || rows.some((r) => !r.startsOn || !r.positionId || !r.jobTitleId || !r.departmentId))
    return "Chọn ngày bắt đầu, phòng ban, vị trí và chức vụ cho từng dòng.";
  try {
    const res = await fetch(getApiBaseUrl() + "/payroll-settings/secondary-assignments/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
      cache: "no-store",
    });
    if (res.ok) return "";
    const message = (await res.json()).message;
    return res.status < 500 && typeof message === "string"
      ? message
      : "Không thể lưu kiêm nhiệm. Kiểm tra quyền và các dòng đã nhập.";
  } catch {
    return "Không kết nối được máy chủ.";
  }
}
