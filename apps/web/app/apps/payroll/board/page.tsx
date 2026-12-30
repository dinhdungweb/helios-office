import type { Route } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PayrollBoard } from "@/components/payroll/payroll-board";
import { PayrollBoardOverview } from "@/components/payroll/payroll-board-overview";
import { PayrollNavigation } from "@/components/payroll/payroll-navigation";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import list from "@/components/payroll/payroll-list.module.css";
import { ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getLauncherDestinations } from "@/lib/app-launcher";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { payrollBoard, payrollBoardPath, payrollBoardTabs } from "@/lib/payroll-board";
import { canViewPayrollCycles } from "@/lib/payroll-cycle";
import { canManagePayroll } from "@/lib/payroll-template";
import { listPayrollCycleSummaries } from "@/lib/payroll-template-actions";

export default async function PayrollBoardPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollBoardPath}`);
  if (!canViewPayrollCycles(account)) notFound();
  const { tab } = await searchParams;
  const active = payrollBoardTabs.find(({ key }) => key === tab) ?? payrollBoardTabs[0];
  const result = active.key === "dashboard" ? await listPayrollCycleSummaries() : null;

  return <UserFrame activeModule="payroll" title={active.label} showSearch={false}
    moduleNavigation={<PayrollNavigation account={account} active="dashboard" />}>
    <main className={`${list.workspace} ${list.cycleList}`}>
      <nav className={list.tabs} aria-label="Dashboard bảng lương">
        {payrollBoardTabs.map(({ key, label }) => <Link key={key} className={list.listTab} aria-current={key === active.key ? "page" : undefined}
          href={(key === "dashboard" ? payrollBoardPath : `${payrollBoardPath}?tab=${key}`) as Route}>{label}</Link>)}
      </nav>
      {!result ? <PayrollBoardOverview canManage={canManagePayroll(account)} personnelPath={getLauncherDestinations(account).personnel} />
        : result.ok ? <PayrollBoard board={payrollBoard(result.data, new Date())} />
          : result.verification ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />}
    </main>
  </UserFrame>;
}
