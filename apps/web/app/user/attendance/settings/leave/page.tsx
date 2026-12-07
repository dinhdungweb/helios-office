import styles from "@/components/attendance/leave-policy.module.css";
import { notFound } from "next/navigation";
import { AttendanceSettingsShell } from "@/components/attendance/attendance-settings-shell";
import { LeavePolicyBoard } from "@/components/attendance/leave-policy-board";
import { leavePolicyRequest } from "@/lib/leave-policy-api";
import type {
  LeavePolicyView,
  LeavePolicyOptions,
} from "@/lib/leave-policy-format";
export default async function AttendanceLeaveSettingsPage() {
  const [settings, options] = await Promise.all([
    leavePolicyRequest<LeavePolicyView>(),
    leavePolicyRequest<LeavePolicyOptions>("/options"),
  ]);
  if (!settings.ok && (settings.status === 401 || settings.status === 403))
    notFound();
  return (
    <AttendanceSettingsShell activeItem="leave" className={styles.shell}>
      {settings.ok && options.ok ? (
        <LeavePolicyBoard initial={settings.data} options={options.data} />
      ) : (
        <p role="alert">
          {!settings.ok
            ? settings.error
            : !options.ok
              ? options.error
              : "Không tải được cài đặt."}
        </p>
      )}
    </AttendanceSettingsShell>
  );
}
