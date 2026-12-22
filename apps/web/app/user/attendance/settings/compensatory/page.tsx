import { AttendanceSettingsShell } from "@/components/attendance/attendance-settings-shell";
import { CompensationSettings } from "@/components/attendance/compensation-settings";
import { leaveReportRequest } from "@/lib/leave-report-api";
import type { SettingsData } from "@/lib/compensatory-actions";
export default async function CompensationSettingsPage() {
  const result = await leaveReportRequest<SettingsData>("/compensatory/settings");
  return (
    <AttendanceSettingsShell activeItem="compensatory">
      {result.ok ? (
        <CompensationSettings data={result.data} />
      ) : (
        <p className="form-error" role="alert">
          {result.error}
        </p>
      )}
    </AttendanceSettingsShell>
  );
}
