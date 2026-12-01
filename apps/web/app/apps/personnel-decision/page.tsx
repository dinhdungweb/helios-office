import { DecisionListBoard } from "@/components/user/personnel-decision-boards";
import { UserFrame } from "@/components/user/user-frame";
import { getDecisions } from "@/lib/decisions-api";

// HR-19: the "Quyết định" module (transfer, appointment, dismissal, salary adjustment).
export default async function PersonnelDecisionListPage() {
  const result = await getDecisions();
  return (
    <UserFrame activeModule="hcns-decisions" showSearch title="Danh sách quyết định">
      <main className="admin-group-list-page personnel-contract-page">
        <DecisionListBoard decisions={result.ok ? result.data : []} error={result.ok ? undefined : result.error} />
      </main>
    </UserFrame>
  );
}
