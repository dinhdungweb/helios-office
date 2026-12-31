import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { ClipboardText, FlowArrow } from "@/lib/icons";
import { getWorkflowAccess } from "@/lib/workflow-actions";
import { WorkflowRunCreateLink } from "./workflow-run-list";
import css from "./workflow.module.css";

// Template pages are for system administrators and the people allowed to create templates (WF-13).
export async function requireWorkflowDesigner(path: string) {
  const user = await getCurrentSessionUserOrSignOut();
  if (!user?.account || user.account.accountStatus !== "active") redirect(`/login?redirectTo=${encodeURIComponent(path)}`);
  if (user.account.adminRole === "system_admin") return { admin: true, creator: false };
  const access = await getWorkflowAccess();
  if (!access.ok || !access.data.creator) redirect("/");
  return access.data;
}

// "Cài đặt quy trình" is for system administrators, as the API enforces.
export async function requireWorkflowAdmin(path: string) {
  const user = await getCurrentSessionUserOrSignOut();
  if (!user?.account || user.account.accountStatus !== "active") redirect(`/login?redirectTo=${encodeURIComponent(path)}`);
  if (user.account.adminRole !== "system_admin") redirect("/");
  return user;
}

export function WorkflowErrorPanel({ title, error }: { title: string; error: string }) {
  return <main className="admin-group-detail-page"><section className="account-api-banner" role="alert"><strong>{title}</strong><span>{error}</span></section></main>;
}

// Trial's Công việc app sidebar; only Quy trình exists in Helios so far (TK group).
export function WorkProcessFrame({ children, title, search, create = true, designer = false }: { children: ReactNode; title: ReactNode; search?: ReactNode; create?: boolean; designer?: boolean }) {
  const navigation = <aside className={css.sidebar} data-mobile-nav data-single={!designer || undefined} aria-label="Công việc">
    <a href="/apps/work-process-process" aria-current="page"><ClipboardText size={22} />Quy trình</a>
    {designer ? <a href="/workflow"><FlowArrow size={22} />Tự động</a> : null}
  </aside>;
  return <UserFrame activeModule="home" title={title} search={search} moduleNavigation={navigation} personalMobileNavigation={!designer} quickCreateAction={create ? <WorkflowRunCreateLink /> : false}>{children}</UserFrame>;
}
