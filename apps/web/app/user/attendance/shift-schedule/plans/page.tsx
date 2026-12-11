import { ShiftPlanSelection, ShiftPlanCheckbox } from "@/components/hcns/shift-plan-selection";
import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PlanningPagination, PlanningSearch, PlanningSettingsLink, PlanningSort, planningHref } from "@/components/hcns/shift-planning-controls";
import styles from "@/components/hcns/shift-planning.module.css";
import { AttendanceListLayout } from "@/components/attendance/attendance-list-layout";
import { PlanningMenu } from "@/components/hcns/shift-planning-menu";
import { FileImport, PencilSimple, Plus } from "@/lib/icons";
import { PlanningExport } from "@/components/hcns/shift-planning-export";
import { ShiftPlanDelete } from "@/components/hcns/shift-plan-delete";
import ui from "@/components/attendance/timesheet.module.css";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { readShiftPlanPreference, saveShiftPlanPreference } from "@/lib/shift-plan-preferences";
import { PLAN_COLUMNS } from "@/lib/shift-plan-columns";
import { PLAN_KINDS, SHIFT_PLANS_PATH, SHIFT_SETUP_PERMISSION, canDeleteShiftPlan, canEditShiftPlan, shiftPlanStatus, type PlanList } from "@/lib/shift-planning";
import { fetchPlanning } from "@/lib/shift-planning-api";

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
  if (params.layout === "default") query.set("layout", "default");
  if (allowed && !["hide", "columns", "sort", "order", "layout"].some((key) => query.has(key))) {
    const preference = await readShiftPlanPreference();
    if (preference) redirect(planningHref(SHIFT_PLANS_PATH, query, Object.fromEntries(new URLSearchParams(preference))));
  }
  const hidden = new Set(query.has("hide") ? query.get("hide")!.split(",") : PLAN_COLUMNS.filter(({ defaultHidden }) => defaultHidden).map(({ key }) => key));
  const preferred = (query.get("columns") ?? "").split(",");
  const columns = PLAN_COLUMNS.filter(({ key, required }) => required || !hidden.has(key)).sort((left, right) => {
    const rank = (key: string) => preferred.includes(key) ? preferred.indexOf(key) : preferred.length + visibleKeys.indexOf(key);
    return rank(left.key) - rank(right.key);
  });
  const apiQuery = new URLSearchParams(query);
  apiQuery.delete("hide");
  apiQuery.delete("columns");
  apiQuery.delete("layout");
  if (order === "asc" || order === "desc") apiQuery.set("direction", order);
  apiQuery.delete("order");
  const result = allowed ? await fetchPlanning<PlanList>("plans", apiQuery) : { error: "Bạn không có quyền quản lý phân ca." };
  const data = result.data;
  const tabs = [["all", "Tất cả"], ...Object.entries(PLAN_KINDS), ["pending", "Chờ duyệt"]] as [keyof PlanList["counts"], string][];
  const selectedTab = query.get("status") ?? query.get("kind") ?? "all";

  return <UserFrame activeModule="attendance" sidebarItem="schedule" title="Phân ca làm việc"
    moduleQuickCreateKeys={allowed ? ["attendance-shift-assignment"] : []}
    search={allowed ? <PlanningSearch action={SHIFT_PLANS_PATH} query={query} label="Tìm phiếu phân ca" /> : undefined}>
    <main className={styles.workspace} aria-label="Phân ca làm việc">
      {data ? <>
        <div className={styles.viewBar}>
          <nav className={styles.tabs} aria-label="Kiểu phân ca">
            {tabs.map(([key, label]) => <Link key={key} className={styles.tab} aria-current={selectedTab === key ? "page" : undefined}
              href={planningHref(SHIFT_PLANS_PATH, query, { kind: key === "all" || key === "pending" ? undefined : key, status: key === "pending" ? key : undefined, page: undefined })}>
              {label}<span className={styles.tabCount}>({data.counts[key]})</span>
            </Link>)}
          </nav>
          <div className={styles.actions}>
            <Link className={ui.action} href="/user/attendance/shift-schedule/new"><Plus size={16} aria-hidden="true" />Tạo phiếu</Link>
          </div>
        </div>
        <PlanningPagination data={data} path={SHIFT_PLANS_PATH} query={query}
          leading={<AttendanceListLayout reorder savePreference={saveShiftPlanPreference} columns={PLAN_COLUMNS.map(({ key, label, width, required, sort, defaultHidden }) => ({ key, label, width, required, sort, defaultHidden }))} path={SHIFT_PLANS_PATH} fallbackSort="createdAt" />}
          trailing={<div className={styles.actions} aria-label="Công cụ phiếu phân ca" role="group">
            <PlanningExport kind="plans" query={apiQuery.toString()} columnKeys={columns.map(({ key }) => key)} />
            <PlanningMenu label="Nhập Excel" icon={<FileImport size={16} aria-hidden="true" />}>
              <Link href="/user/attendance/shift-schedule/plans/import?kind=individual">Nhập phân ca cá nhân theo ngày</Link>
              <Link href="/user/attendance/shift-schedule/plans/import?kind=mobile">Nhập phân ca lưu động theo ngày</Link>
            </PlanningMenu>
            <PlanningSettingsLink />
          </div>} />
        <ShiftPlanSelection key={query.toString()} headers={columns.map(({ label }) => label)}
          rows={data.items.map((row) => ({ id: row.id, title: row.title, updatedAt: row.updatedAt, active: row.active, deletable: canDeleteShiftPlan(row), cells: columns.map(({ value }) => value(row)) }))}>
        <div className={styles.tableArea}>
          <div className={styles.tableWrap} tabIndex={0} aria-label="Danh sách phiếu phân ca, có thể cuộn ngang">
            <table className={`${styles.table} ${styles.planTable}`} style={{ width: columns.reduce((width, column) => width + column.width, 50), minWidth: columns.reduce((width, column) => width + column.width, 50) }}>
              <colgroup><col style={{ width: 50 }} />{columns.map(({ key, width }) => <col key={key} style={{ width }} />)}</colgroup>
              <thead><tr>
                <th scope="col" className={styles.selectionColumn}><ShiftPlanCheckbox /></th>
                {columns.map(({ key, label, sort }) => sort
                  ? <PlanningSort key={key} path={SHIFT_PLANS_PATH} query={query} field={sort} defaultSort="createdAt" defaultDirection="desc" directionKey="order" className={key === "title" ? styles.planTitle : styles[key]}>{label}</PlanningSort>
                  : <th key={key} scope="col" className={styles[key]}>{label}</th>)}
              </tr></thead>
              <tbody>{data.items.map((row) => {
                const status = shiftPlanStatus(row);
                return <tr key={row.id}><td className={styles.selectionColumn}><ShiftPlanCheckbox id={row.id} title={row.title} /></td>{columns.map(({ key, value }) => {
                  const display = value(row);
                  if (key === "title") return <th key={key} scope="row" className={styles.planTitle}><Link href={`${SHIFT_PLANS_PATH}/${row.id}` as Route} title={row.title}><span className={styles.cellText}>{row.title}</span></Link>
                    {canEditShiftPlan(row) && <Link className={styles.rowEdit} href={`/user/attendance/shift-schedule/new?id=${row.id}`} aria-label={`Sửa phiếu ${row.title}`}><PencilSimple size={15} aria-hidden="true" /></Link>}
                    {canDeleteShiftPlan(row) && <ShiftPlanDelete id={row.id} title={row.title} updatedAt={row.updatedAt} icon />}
                  </th>;
                  return <td key={key} className={styles[key]}>{key === "active"
                    ? <span className={styles.status} data-tone={status.tone} title={status.label}>{row.active && row.approvalRequest?.status === "approved" ? "Đã duyệt" : status.label}</span>
                    : key === "step" && row.approvalRequest
                      ? <Link className={styles.workflowStep} data-tone={status.tone} title={String(display)} href={`/user/requests/detail?id=${row.approvalRequest.id}&tab=workflow`}>{display}</Link>
                      : <span className={styles.cellText} title={String(display)}>{display}</span>}</td>;
                })}
                </tr>;
              })}
                {!data.items.length && <tr><td className={styles.emptyCell} colSpan={columns.length + 1}>Không tìm thấy phiếu phân ca.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        </ShiftPlanSelection>
      </> : <div className={styles.tableArea}><StateBlock tone="error" title="Chưa mở được Phân ca làm việc">{result.error}</StateBlock></div>}
    </main>
  </UserFrame>;
}
