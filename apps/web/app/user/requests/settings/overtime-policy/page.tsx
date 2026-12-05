import { redirect } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { OvertimePolicyBoard } from "@/components/user/overtime-policy-board";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { overtimePolicyAction } from "@/lib/request-actions";
import { getLeaveTypes } from "@/lib/request-api";

export default async function OvertimePolicyPage() {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (account?.adminRole !== "system_admin") redirect("/user/requests");
  const [settings, leaveTypes] = await Promise.all([overtimePolicyAction(), getLeaveTypes()]);
  return (
    <UserFrame activeModule="requests" showSearch title="Cấu hình làm thêm">
      <OvertimePolicyBoard
        initial={settings.ok ? settings.data.policy : null}
        initialLimits={settings.ok ? settings.data.limits : {}}
        leaveTypes={leaveTypes.ok ? leaveTypes.data.filter((type) => type.deductsBalance) : []}
        loadError={!settings.ok ? settings.error : !leaveTypes.ok ? leaveTypes.error : undefined}
      />
    </UserFrame>
  );
}
