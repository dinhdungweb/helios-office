import { notFound } from "next/navigation";
import { AlertTable } from "@/components/admin/admin-approval-alerts-board";
import { ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getRequestApprovalAlerts } from "@/lib/admin-approval-alerts-api";
import { getRequestAccess } from "@/lib/request-api";

export default async function RequestAlertsPage() {
  if (!(await getRequestAccess()).canManageWorkflows) notFound();
  const alerts = await getRequestApprovalAlerts();

  return (
    <UserFrame activeModule="requests" sidebarItem="alerts" title="Cảnh báo duyệt">
      <main className="admin-approval-page" aria-label="Cảnh báo duyệt">
        <section className="admin-approval-panel" aria-label="Danh sách cảnh báo">
          {alerts.ok ? <AlertTable emptyText="Không có cảnh báo duyệt" items={alerts.items} tableLabel="Danh sách cảnh báo duyệt" />
            : <ErrorState title="Không tải được cảnh báo duyệt" />}
        </section>
      </main>
    </UserFrame>
  );
}
