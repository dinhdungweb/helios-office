import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import machine from "@/components/attendance/attendance-machines.module.css";
import { AttendanceListLayout } from "@/components/attendance/attendance-list-layout";
import { AttendanceTabBar } from "@/components/attendance/attendance-tab-bar";
import { TemplatePanel } from "@/components/attendance/template-panel";
import { ShiftPlanDetail, loadShiftPlan } from "@/components/hcns/shift-plan-detail";
import { ShiftPlanCheckbox, ShiftPlanCount, ShiftPlanHeading, ShiftPlanRows, ShiftPlanSelection } from "@/components/hcns/shift-plan-selection";
import { ShiftPlanViewMenu } from "@/components/hcns/shift-plan-view-menu";
import { PlanningPagination, PlanningSettingsLink, PlanningSort } from "@/components/hcns/shift-planning-controls";
import { PlanExport } from "@/components/hcns/shift-planning-export";
import { PlanningMenu } from "@/components/hcns/shift-planning-menu";
import styles from "@/components/hcns/shift-planning.module.css";
import { ShiftSearch, ShiftShortcuts } from "@/components/hcns/shift-search";
import { StateBlock } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { Check, CircleDot, FileImport, Play } from "@/lib/icons";
import { PLAN_COLUMNS } from "@/lib/shift-plan-columns";
import { readShiftPlanPreference, saveShiftPlanPreference } from "@/lib/shift-plan-preferences";
import { PLAN_KINDS, SHIFT_PLANS_PATH, SHIFT_SETUP_PERMISSION, canDeleteShiftPlan, canEditShiftPlan, isRejectedShiftPlan, planningHref, shiftPlanDecision, shiftPlanStatus, type PlanList } from "@/lib/shift-planning";
import { fetchPlanning } from "@/lib/shift-planning-api";
import { PLAN_SEARCH_DEFAULTS, planSearchFields } from "@/lib/shift-search-fields";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

const SHORTCUTS = "attendance.shift-plans.shortcuts";
// Trial leaves these out of the "Chưa Duyệt" tab.
const PENDING_HIDDEN = ["kind", "category", "departments"];
const STEP_ICONS = { success: Check, warning: Play, danger: CircleDot, neutral: Play };

export default async function ShiftPlansPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, user] = await Promise.all([searchParams, getCurrentSessionUserOrSignOut()]);
  const allowed = user?.account?.adminRole === "system_admin" || user?.account?.effectivePermissionKeys?.includes(SHIFT_SETUP_PERMISSION);
  const query = new URLSearchParams();
  if (typeof params.q === "string" && params.q.trim()) query.set("q", params.q.trim().slice(0, 160));
  if (typeof params.kind === "string" && Object.hasOwn(PLAN_KINDS, params.kind)) query.set("kind", params.kind);
  if (params.status === "pending") query.set("status", "pending");
  if (typeof params.sort === "string" && PLAN_COLUMNS.some(({ sort }) => sort === params.sort)) query.set("sort", params.sort);
  const order = params.order ?? params.direction;
  if (order === "asc" || order === "desc") query.set("order", order);
  const visibleKeys = PLAN_COLUMNS.map(({ key }) => key);
  for (const parameter of ["hide", "columns"] as const) {
    const value = params[parameter];
    if (typeof value === "string") {
      const keys = [...new Set(value.split(",").filter((key) => visibleKeys.includes(key) || (parameter === "hide" && key === "none")))];
      if (keys.length) query.set(parameter, keys.join(","));
    }
  }
  if (typeof params.page === "string" && /^[1-9]\d{0,5}$/.test(params.page)) query.set("page", params.page);
  if (typeof params.filter === "string" && params.filter.length <= 24000) query.set("filter", params.filter);
  const view = params.view === "slide" || params.view === "split" ? params.view : "default";
  if (view !== "default") query.set("view", view);
  if (params.layout === "default") query.set("layout", "default");
  if (allowed && !["hide", "columns", "sort", "order", "layout"].some((key) => query.has(key))) {
    const preference = await readShiftPlanPreference();
    if (preference) redirect(planningHref(SHIFT_PLANS_PATH, query, Object.fromEntries(new URLSearchParams(preference))));
  }
  const hidden = new Set(query.has("hide") ? query.get("hide")!.split(",") : PLAN_COLUMNS.filter(({ defaultHidden }) => defaultHidden).map(({ key }) => key));
  const preferred = (query.get("columns") ?? "").split(",");
  const pendingTab = query.get("status") === "pending";
  const columns = PLAN_COLUMNS.filter(({ key, required }) => required || !(hidden.has(key) || (pendingTab && !query.has("hide") && PENDING_HIDDEN.includes(key)))).sort((left, right) => {
    const rank = (key: string) => preferred.includes(key) ? preferred.indexOf(key) : preferred.length + visibleKeys.indexOf(key);
    return rank(left.key) - rank(right.key);
  });
  const apiQuery = new URLSearchParams(query);
  apiQuery.delete("hide");
  apiQuery.delete("columns");
  apiQuery.delete("layout");
  apiQuery.delete("view");
  if (order === "asc" || order === "desc") apiQuery.set("direction", order);
  apiQuery.delete("order");
  const preview = allowed && view !== "default" && typeof params.preview === "string" && /^[\w-]{1,100}$/.test(params.preview) ? params.preview : "";
  const [result, opened] = await Promise.all([
    allowed ? fetchPlanning<PlanList>("plans", apiQuery) : { error: "Bạn không có quyền quản lý phân ca.", data: undefined },
    preview ? loadShiftPlan(preview) : null
  ]);
  const data = result.data;
  const tabs = [["all", "Tất cả"], ...Object.entries(PLAN_KINDS), ["pending", "Chưa Duyệt"]] as [keyof PlanList["counts"], string][];
  const selectedTab = query.get("status") ?? query.get("kind") ?? "all";

  const search = <ShiftSearch key={query.toString()} path={SHIFT_PLANS_PATH} label="Tìm phiếu phân ca" fields={planSearchFields(data?.options)} defaults={PLAN_SEARCH_DEFAULTS} shortcuts={SHORTCUTS} />;
  const width = columns.reduce((total, column) => total + column.width, 50);
  const detail = opened && (opened.ok ? <ShiftPlanDetail result={opened} user={user} quick /> : <StateBlock tone="error" title="Chưa mở được phiếu phân ca">{opened.error}</StateBlock>);

  return <UserFrame activeModule="attendance" sidebarItem="schedule" title="Phân công ca làm việc"
    moduleQuickCreateKeys={allowed ? ["attendance-shift-assignment"] : []} search={allowed ? search : undefined}>
    <main className={`${styles.workspace} ${styles.fullHeight} shift-schedule-page`} aria-label="Phân công ca làm việc">
      {data ? <TemplatePanel fill split={view === "split"} label="Xem nhanh phiếu phân ca" detail={detail} closeHref={planningHref(SHIFT_PLANS_PATH, query, {})}>
        <ShiftPlanSelection key={query.toString()} columnKeys={columns.map(({ key }) => key)}
          rows={data.items.map((row) => ({ id: row.id, title: row.title, updatedAt: row.updatedAt, active: row.active, deletable: canDeleteShiftPlan(row), editable: canEditShiftPlan(row), rejected: isRejectedShiftPlan(row), decision: shiftPlanDecision(row, user?.account?.employeeId) }))}>
          <div className={`${styles.viewBar} ${styles.tabBar}`}>
            <ShiftPlanHeading><AttendanceTabBar storageKey="shift-plans" title="Phân công ca làm việc" active={selectedTab}
              tabs={tabs.map(([key, label]) => ({ key, label: `${label} (${data.counts[key]})`, href: planningHref(SHIFT_PLANS_PATH, query, { kind: key === "all" || key === "pending" ? undefined : key, status: key === "pending" ? key : undefined, page: undefined }) }))} /></ShiftPlanHeading>
          </div>
          <div className={machine.mobileSearch}>{search}</div>
          <PlanningPagination data={data} path={SHIFT_PLANS_PATH} query={query} count={(text) => <ShiftPlanCount>{text}</ShiftPlanCount>}
            leading={<>
              <AttendanceListLayout reorder savePreference={saveShiftPlanPreference} columns={PLAN_COLUMNS.map(({ key, label, width, required, sort, defaultHidden }) => ({ key, label, width, required, sort, defaultHidden }))} path={SHIFT_PLANS_PATH} fallbackSort="createdAt" />
              <ShiftPlanViewMenu path={SHIFT_PLANS_PATH} query={query.toString()} view={view} />
            </>}
            trailing={<ToolbarMenu className={styles.actions} aria-label="Công cụ phiếu phân ca" role="group">
              <ShiftShortcuts scope={SHORTCUTS} path={SHIFT_PLANS_PATH} />
              <PlanExport query={apiQuery.toString()} columnKeys={columns.map(({ key }) => key)} />
              <PlanningMenu label="Import" icon={<FileImport size={16} aria-hidden="true" />}>
                <Link href="/user/attendance/shift-schedule/plans/import?kind=individual">Import phân ca cá nhân theo ngày</Link>
                <Link href="/user/attendance/shift-schedule/plans/import?kind=mobile">Import phân ca lưu động theo ngày</Link>
              </PlanningMenu>
              <PlanningSettingsLink />
            </ToolbarMenu>} />
          <ShiftPlanRows>
            <div className={styles.tableWrap} tabIndex={0} aria-label="Danh sách phiếu phân ca, có thể cuộn ngang">
              <table className={`${styles.table} ${styles.planTable}`} style={{ minWidth: width }}>
                <colgroup><col style={{ width: 50 }} />{columns.map(({ key, width }) => <col key={key} style={{ width }} />)}</colgroup>
                <thead><tr>
                  <th scope="col" className={styles.selectionColumn}><ShiftPlanCheckbox /></th>
                  {columns.map(({ key, label, sort }) => sort
                    ? <PlanningSort key={key} path={SHIFT_PLANS_PATH} query={query} field={sort} defaultSort="createdAt" defaultDirection="desc" directionKey="order" className={key === "title" ? styles.planTitle : styles[key]}>{label}</PlanningSort>
                    : <th key={key} scope="col" className={styles[key]}>{label}</th>)}
                </tr></thead>
                <tbody>{data.items.map((row) => {
                  const status = shiftPlanStatus(row);
                  const StepIcon = STEP_ICONS[status.tone as keyof typeof STEP_ICONS] ?? Play;
                  return <tr key={row.id} data-plan={row.id} data-preview={preview === row.id || undefined}><td className={styles.selectionColumn}><ShiftPlanCheckbox id={row.id} title={row.title} /></td>{columns.map(({ key, value }) => {
                    const display = value(row);
                    if (key === "title") return <th key={key} scope="row" className={styles.planTitle}><Link title={row.title} prefetch={false} scroll={view === "default"}
                      href={view === "default" ? `${SHIFT_PLANS_PATH}/${row.id}` as Route : planningHref(SHIFT_PLANS_PATH, query, { preview: row.id })}><span className={styles.cellText}>{row.title}</span></Link></th>;
                    return <td key={key} className={styles[key]}>{key === "active"
                      ? <span className={styles.status} data-tone={status.tone} title={status.label}>{status.label}</span>
                      : key === "step" && row.approvalRequest
                        ? <Link className={styles.workflowStep} data-tone={status.tone} title={String(display)} href={`/user/requests/detail?id=${row.approvalRequest.id}&tab=workflow`}><span className={styles.cellText}>{display}</span><StepIcon size={12} aria-hidden="true" /></Link>
                        : <span className={styles.cellText} title={String(display)}>{display}</span>}</td>;
                  })}</tr>;
                })}
                  {!data.items.length && <tr><td className={styles.emptyCell} colSpan={columns.length + 1}>Không tìm thấy phiếu phân ca.</td></tr>}
                </tbody>
              </table>
            </div>
          </ShiftPlanRows>
        </ShiftPlanSelection>
      </TemplatePanel> : <div className={styles.tableArea}><StateBlock tone="error" title="Chưa mở được Phân ca làm việc">{result.error}</StateBlock></div>}
    </main>
  </UserFrame>;
}
