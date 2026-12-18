import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { ClipboardText } from "@/lib/icons";
import { WorkflowRunCreateLink } from "./workflow-run-list";
import css from "./workflow.module.css";

// Template pages are for system administrators, as the API enforces.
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
export function WorkProcessFrame({ children, title, create = true }: { children: ReactNode; title: ReactNode; create?: boolean }) {
  const navigation = <aside className={css.sidebar} aria-label="Công việc">
    <a href="/apps/work-process-process" aria-current="page"><ClipboardText size={22} />Quy trình</a>
  </aside>;
  return <UserFrame activeModule="home" title={title} moduleNavigation={navigation} quickCreateAction={create ? <WorkflowRunCreateLink /> : false}>{children}</UserFrame>;
}
