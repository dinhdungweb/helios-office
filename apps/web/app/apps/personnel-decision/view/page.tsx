import { DecisionDetailBoard } from "@/components/user/personnel-decision-boards";
import { UserFrame } from "@/components/user/user-frame";
import { getDecision } from "@/lib/decisions-api";

export default async function PersonnelDecisionDetailPage({ searchParams }: { searchParams?: Promise<{ ID?: string; id?: string }> }) {
  const params = searchParams ? await searchParams : undefined;
  const result = await getDecision(params?.ID ?? params?.id);
  return (
    <UserFrame activeModule="hcns-decisions" showSearch title={result.ok ? result.data.number : "Quyết định"}>
      {result.ok ? (
        <DecisionDetailBoard decision={result.data} />
      ) : (
        <main className="admin-group-detail-page">
          <section className="account-api-banner" role="alert">
            <strong>Không mở được quyết định</strong>
            <span>{result.error}</span>
          </section>
        </main>
      )}
    </UserFrame>
  );
}
