import type { Route } from "next";
import { redirect } from "next/navigation";

// Holidays are kept under Công → Ngày nghỉ, like 1Office (AT-10, LV-41).
export default function MovedHolidaySettingsPage() {
  redirect("/user/attendance/holidays" as Route);
}
