import { redirect } from "next/navigation";
import { RequestReasonSettingsShell } from "@/components/user/request-reason-settings-shell";
import { RequestSettingsBoard } from "@/components/user/request-settings-board";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getRequestCatalogAction, overtimeReasonTargetsAction, requestSettingsAction } from "@/lib/request-actions";
import { getLeaveTypes } from "@/lib/request-api";

export default async function RequestSettingsPage() {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (account?.adminRole !== "system_admin") redirect("/user/requests");
  const [settings, leaveTypes, targets, labels] = await Promise.all([requestSettingsAction(), getLeaveTypes(), overtimeReasonTargetsAction(), getRequestCatalogAction("label")]);
  const failed = [settings, leaveTypes, targets, labels].find((result) => !result.ok);
  return (
    <RequestReasonSettingsShell>
      {settings.ok && leaveTypes.ok && targets.ok && labels.ok
        ? <RequestSettingsBoard initial={settings.data} leaveTypes={leaveTypes.data.filter((type) => type.deductsBalance)} departments={targets.data.departments} labels={labels.data.items} />
        : <p role="alert" className="form-error">{failed && !failed.ok ? failed.error : ""}</p>}
    </RequestReasonSettingsShell>
  );
}
