import type { ReactNode } from "react";
import { UserFrame } from "@/components/user/user-frame";
import { CheckCircle, FlowArrow } from "@/lib/icons";
import css from "./workflow.module.css";

// Trial's "Tự động" settings: Tự động (work processes) next to Duyệt (approval workflows).
export function WorkflowAdminShell({ children, title, quickCreateAction }: { children: ReactNode; title: ReactNode; quickCreateAction?: ReactNode }) {
  const navigation = <aside className={css.sidebar} aria-label="Tự động">
    <a href="/workflow" aria-current="page"><FlowArrow size={22} />Tự động</a>
    <a href="/admin/settings/approval-workflows"><CheckCircle size={22} />Duyệt</a>
  </aside>;
  return <UserFrame activeModule="admin" title={title} moduleNavigation={navigation} quickCreateAction={quickCreateAction}>{children}</UserFrame>;
}
