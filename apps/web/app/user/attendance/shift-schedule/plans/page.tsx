import type { Route } from "next";
import Link from "next/link";
import { PlanningPagination, PlanningSearch, PlanningSettingsLink, PlanningSort, planningHref } from "@/components/hcns/shift-planning-controls";
import styles from "@/components/hcns/shift-planning.module.css";
import { MealReportExport } from "@/components/attendance/meal-report-export";
import ui from "@/components/attendance/timesheet.module.css";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { formatDate } from "@/lib/request-format";
import { PLAN_CATEGORIES, PLAN_KINDS, SHIFT_PLANS_PATH, SHIFT_SETUP_PERMISSION, shiftPlanStatus, shiftPlanSteps, type PlanList } from "@/lib/shift-planning";
import { fetchPlanning } from "@/lib/shift-planning-api";

const columns = [
  ["title", "Tiêu đề"], ["kind", "Kiểu phân ca"], ["category", "Loại ca"], ["from", "Từ ngày"],
  ["to", "Đến ngày"], ["active", "Trạng thái"], ["createdAt", "Ngày tạo"]
] as const;

export default async function ShiftPlansPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, user] = await Promise.all([searchParams, getCurrentSessionUserOrSignOut()]);
  const allowed = user?.account?.adminRole === "system_admin" || user?.account?.effectivePermissionKeys?.includes(SHIFT_SETUP_PERMISSION);
  const query = new URLSearchParams();
  if (typeof params.q === "string" && params.q.trim()) query.set("q", params.q.trim().slice(0, 160));
  if (typeof params.kind === "string" && Object.hasOwn(PLAN_KINDS, params.kind)) query.set("kind", params.kind);
  if (params.status === "pending") query.set("status", "pending");
  if (typeof params.sort === "string" && columns.some(([key]) => key === params.sort)) query.set("sort", params.sort);
  if (params.direction === "asc" || params.direction === "desc") query.set("direction", params.direction);
  if (typeof params.page === "string" && /^[1-9]\d{0,5}$/.test(params.page)) query.set("page", params.page);
  const result = allowed ? await fetchPlanning<PlanList>("plans", query) : { error: "Bạn không có quyền quản lý phân ca." };
  const data = result.data;
  const tabs = [["all", "Tất cả"], ...Object.entries(PLAN_KINDS), ["pending", "Chờ duyệt"]] as [keyof PlanList["counts"], string][];
  const selectedTab = query.get("status") ?? query.get("kind") ?? "all";

  return <UserFrame activeModule="attendance" sidebarItem="schedule" title="Phân ca làm việc"
    moduleQuickCreateKeys={allowed ? ["attendance-shift-assignment"] : []}
    search={allowed ? <PlanningSearch action={SHIFT_PLANS_PATH} query={query} label="Tìm phiếu phân ca" /> : undefined}>
    <main className={styles.page} aria-label="Phân ca làm việc">
      {data ? <section className={styles.panel} aria-labelledby="plan-list-heading">
        <div className={styles.toolbar}>
          <h1 id="plan-list-heading">Phiếu phân ca</h1>
          <div className={styles.actions}>
            <MealReportExport compact label="Xuất trang" sheetName="Phân ca làm việc" fileName="phan-ca-lam-viec.xlsx" headers={[...columns.map(([, label]) => label), "Bước duyệt", "Phòng ban"]} rows={data.items.map((row) =>
              [row.title, PLAN_KINDS[row.kind], PLAN_CATEGORIES[row.category], formatDate(row.from), formatDate(row.to), shiftPlanStatus(row).label, formatDate(row.createdAt), shiftPlanSteps(row.approvalRequest), row.departments.join(", ")])} />
            <details className={ui.viewMenu}>
              <summary>Nhập Excel</summary>
              <div>
                <Link href="/user/attendance/shift-schedule/plans/import?kind=individual">Nhập phân ca cá nhân theo ngày</Link>
                <Link href="/user/attendance/shift-schedule/plans/import?kind=mobile">Nhập phân ca lưu động theo ngày</Link>
              </div>
            </details>
            <PlanningSettingsLink />
            <Link className="primary-button" href="/user/attendance/shift-schedule/new">Tạo phiếu phân ca</Link>
          </div>
        </div>
        <nav className={styles.tabs} aria-label="Kiểu phân ca">
          {tabs.map(([key, label]) => <Link key={key} className={styles.tab} aria-current={selectedTab === key ? "page" : undefined} href={planningHref(SHIFT_PLANS_PATH, query, { kind: key === "all" || key === "pending" ? undefined : key, status: key === "pending" ? key : undefined, page: undefined })}>
            {label} ({data.counts[key]})
          </Link>)}
        </nav>
        <PlanningPagination data={data} path={SHIFT_PLANS_PATH} query={query} />
        <div className={styles.tableWrap} tabIndex={0} aria-label="Danh sách phiếu phân ca">
          <table className={styles.table}>
            <thead><tr>{columns.map(([field, label]) => <PlanningSort key={field} path={SHIFT_PLANS_PATH} query={query} field={field} defaultSort="createdAt" defaultDirection="desc">{label}</PlanningSort>)}<th scope="col">Bước duyệt</th><th scope="col">Phòng ban</th><th scope="col">Thao tác</th></tr></thead>
            <tbody>{data.items.map((row) => <tr key={row.id}>
              <th scope="row"><Link href={`${SHIFT_PLANS_PATH}/${row.id}` as Route}>{row.title}</Link></th>
              <td>{PLAN_KINDS[row.kind]}</td><td>{PLAN_CATEGORIES[row.category]}</td>
              <td>{formatDate(row.from)}</td><td>{formatDate(row.to)}</td>
              <td><span className={styles.status} data-tone={shiftPlanStatus(row).tone}>{shiftPlanStatus(row).label}</span></td>
              <td>{formatDate(row.createdAt)}</td><td>{shiftPlanSteps(row.approvalRequest) || "—"}</td><td>{row.departments.join(", ") || "—"}</td>
              <td>{row.active ? <Link className={ui.action} href={`/user/attendance/shift-schedule/new?id=${row.id}`}>Sửa</Link> : "—"}</td>
            </tr>)}
              {!data.items.length && <tr><td colSpan={columns.length + 3}>Không tìm thấy phiếu phân ca.</td></tr>}
            </tbody>
          </table>
        </div>
      </section> : <StateBlock tone="error" title="Chưa mở được Phân ca làm việc">{result.error}</StateBlock>}
    </main>
  </UserFrame>;
}
