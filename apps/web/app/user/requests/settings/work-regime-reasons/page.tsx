import { redirect } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { WorkRegimeReasonsBoard } from "@/components/user/work-regime-reasons-board";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { workRegimeReasonsAction } from "@/lib/request-actions";

export default async function WorkRegimeReasonsPage() {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (account?.adminRole !== "system_admin" && !account?.effectivePermissionKeys.includes("permission.attendance-timesheets.manage")) redirect("/user/requests");
  const reasons = await workRegimeReasonsAction();
  return (
    <UserFrame activeModule="requests" title="Lý do làm theo chế độ" showSearch>
      <WorkRegimeReasonsBoard reasons={reasons.ok ? reasons.data : []} loadError={reasons.ok ? null : reasons.error} />
    </UserFrame>
  );
}
