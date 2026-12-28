import { AttendanceSettingsShell } from "@/components/attendance/attendance-settings-shell";
import { ShiftSettingsBoard } from "@/components/admin/shift-settings-board";
import { getShiftSettingsData } from "@/lib/shift-api";

// Công → Cài đặt → Ca làm việc (AT-05, AT-29).
export default async function AttendanceShiftSettingsPage() {
  const data = await getShiftSettingsData();

  return (
    <AttendanceSettingsShell activeItem="shifts">
      <ShiftSettingsBoard data={data} />
    </AttendanceSettingsShell>
  );
}
