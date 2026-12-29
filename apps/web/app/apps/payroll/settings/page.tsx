import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PayrollGeneralSettingsForm } from "@/components/payroll/payroll-general-settings";
import { ApprovalWorkflowSettingsBoard } from "@/components/admin/approval-workflow-settings-board";
import { PayrollLockRules } from "@/components/payroll/payroll-lock-rules";
import { PayrollIntegrationSettings } from "@/components/payroll/payroll-integration-settings";
import { PayrollProductTypes } from "@/components/payroll/payroll-product-types";
import { PayrollSecondaryAssignments } from "@/components/payroll/payroll-secondary-assignments";
import { PayrollTemplateAccess } from "@/components/payroll/payroll-template-access";
import { ErrorState } from "@/components/ui/primitives";
import { NotificationBell } from "@/components/user/notification-bell";
import { ProfileMenu } from "@/components/user/profile-menu";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getApprovalWorkflowData } from "@/lib/approval-workflow-api";
import { CaretDown, CaretLeft, GearSix, House } from "@/lib/icons";
import { currentUser } from "@/lib/mock-data";
import { payrollCyclePath, type PayrollCycleListUrl } from "@/lib/payroll-cycle";
import { payrollTemplatePath } from "@/lib/payroll-template";
import { payrollProductsPath, payrollSettingsPath } from "@/lib/payroll-settings";
import { getPayrollGeneralSettings, getPayrollIntegrationStatus, getPayrollLockRules, getPayrollProductTypes, getPayrollSecondaryAssignments } from "@/lib/payroll-template-actions";
import styles from "@/components/payroll/payroll-general-settings.module.css";

export default async function PayrollSettingsPage({ searchParams }: { searchParams: Promise<{ back?: string; section?: string }> }) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect(`/login?redirectTo=${payrollSettingsPath}`);
  if (account.adminRole !== "system_admin" || account.accountStatus !== "active") notFound();

  const { back, section } = await searchParams;
  const view = section === "alerts" || section === "product-types" || section === "workflows" || section === "api" || section === "secondary" ? section : "general";
  const general = view === "general" ? await getPayrollGeneralSettings() : null;
  const rules = view === "alerts" ? await getPayrollLockRules() : null;
  const productTypes = view === "product-types" ? await getPayrollProductTypes() : null;
  const workflows = view === "workflows" ? await getApprovalWorkflowData() : null;
  const integration = view === "api" ? await getPayrollIntegrationStatus() : null;
  const secondary = view === "secondary" ? await getPayrollSecondaryAssignments() : null;
  const result = general ?? rules ?? productTypes ?? integration ?? secondary;
  const backHref = typeof back === "string" && (back === payrollProductsPath || back.startsWith(`${payrollProductsPath}?`) || back.startsWith(`${payrollCyclePath}?`) || back === payrollTemplatePath || back.startsWith(`${payrollTemplatePath}?`)) ? back as PayrollCycleListUrl : payrollCyclePath;
  const backLink = <Link href={backHref} className="personnel-settings-back"><CaretLeft size={16} aria-hidden="true" />Quay lại phân hệ</Link>;
  const link = (section: string, label: string) => <Link
    href={`${payrollSettingsPath}?${new URLSearchParams({ back: backHref, ...(section !== "general" && { section }) })}`}
    className={view === section ? "is-current" : undefined} aria-current={view === section ? "page" : undefined}>{label}</Link>;
  const profile = { ...currentUser, name: account.displayName, avatar: account.displayName.trim().split(/\s+/).slice(-2).map((part) => part[0]).join("").toUpperCase() };

  return (
    <div className={`personnel-settings-shell ${styles.shell}`}>
      <aside className="personnel-settings-sidebar">
        {backLink}
        <nav className="personnel-settings-nav" aria-label="Điều hướng cài đặt lương">
          <section>
            <h2><GearSix size={17} aria-hidden="true" />Cài đặt chung<CaretDown size={15} aria-hidden="true" /></h2>
            <div>
              {link("general", "Bảng lương")}
              {link("product-types", "Loại sản phẩm")}
              {link("api", "API bảng lương")}
              {link("alerts", "Cảnh báo khi chốt lương")}
              {link("workflows", "Quy trình duyệt")}
            </div>
          </section>
        </nav>
      </aside>
      <div className="personnel-settings-workspace">
        <header className={`personnel-settings-topbar ${styles.topbar}`}>
          <div className={styles.topbarInner}>
            <span className={styles.mobileBack}>{backLink}</span>
            <h1>Bảng lương</h1>
            <nav className="personnel-settings-top-actions" aria-label="Truy cập nhanh">
              <Link className="icon-button" href="/user" aria-label="Trang chủ"><House size={18} aria-hidden="true" /></Link>
              <NotificationBell />
              <ProfileMenu canOpenAdminSettings user={profile} />
            </nav>
          </div>
        </header>
        <main className={`personnel-settings-main ${styles.content}`}>
          {general?.ok && <PayrollGeneralSettingsForm data={general.data} />}
          {rules?.ok && <PayrollLockRules data={rules.data} />}
          {productTypes?.ok && <PayrollProductTypes data={productTypes.data} />}
          {integration?.ok && <PayrollIntegrationSettings data={integration.data} />}
          {secondary?.ok && <PayrollSecondaryAssignments data={secondary.data} />}
          {workflows && <ApprovalWorkflowSettingsBoard payroll data={{ ...workflows, workflows: workflows.workflows.filter(({ objectType }) => objectType === "payroll_cycle") }} />}
          {result && !result.ok && (result.verification
            ? <PayrollTemplateAccess status={result.verification} /> : <ErrorState title={result.error} />)}
        </main>
      </div>
    </div>
  );
}
