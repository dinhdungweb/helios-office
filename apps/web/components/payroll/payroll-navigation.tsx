import { ModuleSidebar } from "@/components/user/module-sidebar";
import { getLauncherDestinations } from "@/lib/app-launcher";
import type { CurrentSessionUser } from "@/lib/auth-user";
import { getModuleSidebar } from "@/lib/module-sidebar";
import styles from "./payroll-list.module.css";

export function PayrollNavigation({ account, active }: {
  account: NonNullable<CurrentSessionUser["account"]>;
  active: "dashboard" | "cycles" | "templates" | "products" | "tax" | "reports";
}) {
  const launcher = getLauncherDestinations(account);
  return <ModuleSidebar active={active} className={styles.payrollRail} config={getModuleSidebar("payroll", account, launcher)} launcher={launcher} />;
}
