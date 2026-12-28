"use server";

import { fetchPlanning } from "./shift-planning-api";
import { registrationsByDate, type PlanningPage, type RegistrationRow } from "./shift-planning";
import { formatDate, REQUEST_STATUS_LABEL } from "./request-format";
import { addCalendarDays, monthRange } from "./shift-format";

export async function registrationExportAction(query: string) {
  const params = new URLSearchParams(query);
  params.set("export", "all");
  params.delete("page");
  const month = params.get("month") ?? "";
  if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) return { error: "Chọn tháng để xuất bảng đăng ký." };
  const { data, error } = await fetchPlanning<PlanningPage<RegistrationRow>>("registrations", params);
  if (!data) return { error };
  const { from, to } = monthRange(`${month}-01`);
  const dates = Array.from({ length: Number(to.slice(-2)) }, (_, index) => addCalendarDays(from, index));
  return {
    headers: ["Mã NV", "Họ và tên", "Phòng ban", "Vị trí", ...dates.map(formatDate)],
    rows: data.items.map(({ employee, entries }) => {
      const byDay = registrationsByDate(entries);
      return [employee.code, employee.fullName, employee.department.name, employee.position?.name ?? "",
        ...dates.map((date) => byDay.get(date)?.map(({ code, status }) => `${code} (${REQUEST_STATUS_LABEL[status]})`).join("; ") ?? "")];
    }),
    sheetName: "Đăng ký ca", fileName: `dang-ky-ca-${month}.xlsx`
  };
}
