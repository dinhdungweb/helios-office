import { AttendanceSettingsShell } from "@/components/attendance/attendance-settings-shell";
import { CompensationSettings } from "@/components/attendance/compensation-settings";
import { requestSettingsAction } from "@/lib/request-actions";
import { getLeaveTypes } from "@/lib/request-api";

export default async function CompensationSettingsPage() {
  const [result, types] = await Promise.all([requestSettingsAction(), getLeaveTypes()]);
  return (
    <AttendanceSettingsShell activeItem="compensatory">
      {result.ok && types.ok ? (
        <CompensationSettings
          initial={result.data.policy}
          canManage={result.data.canManage}
          types={types.data.filter((t) => t.deductsBalance).map((t) => ({ value: t.id, label: t.name }))}
        />
      ) : (
        <p role="alert" className="form-error">
          {!result.ok ? result.error : !types.ok ? types.error : ""}
        </p>
      )}
    </AttendanceSettingsShell>
  );
}
