import { warningAccess, warningsPath } from "@/lib/contract-warnings";
import { AppLauncher } from "@/components/dashboard/app-launcher";
import { getLauncherDestinations } from "@/lib/app-launcher";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import type { ReactNode } from "react";
import { UserFrame } from "@/components/user/user-frame";
import { CheckCircle, FlowArrow, WarningCircle } from "@/lib/icons";
import css from "./workflow.module.css";

// Trial's "Tự động" settings: Tự động (work processes) next to Duyệt (approval workflows).
export async function WorkflowAdminShell({
  children,
  title,
  quickCreateAction,
  warning = false,
  search,
  admin = true
}: {
  children: ReactNode;
  title: ReactNode;
  quickCreateAction?: ReactNode;
  warning?: boolean;
  search?: ReactNode;
  admin?: boolean;
}) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  const alerts = warningAccess(account);
  const navigation = (
    <aside className={css.sidebar} data-mobile-nav data-warning={warning || undefined} aria-label="Tự động">
      {warning && (
        <div className={css.launcher}>
          <AppLauncher destinations={getLauncherDestinations(account)} />
        </div>
      )}
      {(!warning || admin) && <a href="/workflow" aria-current={warning ? undefined : "page"}>
        <FlowArrow size={22} />
        Tự động
      </a>}
      {admin ? (
        <a href="/admin/settings/approval-workflows">
          <CheckCircle size={22} />
          Duyệt
        </a>
      ) : null}
      {(alerts.view || alerts.create) && (
        <a href={alerts.view ? warningsPath : warningsPath + "/add"} aria-current={warning ? "page" : undefined}>
          <WarningCircle size={22} />
          Cảnh báo
        </a>
      )}
    </aside>
  );
  return (
    <UserFrame
      search={search}
      activeModule={admin ? "admin" : "home"}
      title={title}
      moduleNavigation={navigation}
      quickCreateAction={quickCreateAction}
    >
      {children}
    </UserFrame>
  );
}
