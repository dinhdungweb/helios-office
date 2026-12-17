import { notFound, redirect } from "next/navigation";
import { RequestCatalogBoard } from "@/components/user/request-catalog-board";
import { RequestReasonSettingsShell } from "@/components/user/request-reason-settings-shell";
import { canManageAbsenceReasons } from "@/lib/absence-access";
import { getRequestCatalogAction, getRequestCatalogTargetsAction } from "@/lib/request-actions";

const kinds = ["checkin", "trip", "transport", "fee"] as const;

// LV-40: Lý do checkin/out, Lý do công tác, Phương tiện công tác, Công tác phí.
export default async function RequestCatalogPage({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ q?: string }> }) {
  if (!await canManageAbsenceReasons()) redirect("/user/requests");
  const value = (await params).kind;
  const kind = kinds.find((item) => item === value);
  if (!kind) notFound();
  const [{ q }, catalog, targets] = await Promise.all([searchParams, getRequestCatalogAction(kind), getRequestCatalogTargetsAction()]);
  const search = typeof q === "string" ? q.slice(0, 200) : "";
  return <RequestReasonSettingsShell search={search} tab={kind}>
    <RequestCatalogBoard key={kind} kind={kind} initial={catalog.ok ? catalog.data.items : null} targets={targets.ok ? targets.data : null}
      initialError={!catalog.ok ? catalog.error : targets.ok ? "" : targets.error} search={search} />
  </RequestReasonSettingsShell>;
}
