import type { ReactNode } from "react";
import { CaretLeft, CaretRight, MagnifyingGlass } from "@/lib/icons";
import { PayrollListControls, PayrollPagePicker, payrollListUrl, type ListColumn, type PayrollListParams, type PayrollListPath } from "./payroll-list-controls";
import styles from "./payroll-list.module.css";
import { PayrollShortcutMenu } from "./payroll-cycle-shortcuts";

const pageSize = 50;

export function payrollListPage<T>(params: PayrollListParams, rows: T[], keywords: (row: T) => string) {
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const term = query.toLocaleLowerCase("vi");
  const matches = term ? rows.filter((row) => keywords(row).toLocaleLowerCase("vi").includes(term)) : rows;
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const requested = Number(params.page ?? 1);
  const page = Math.min(Number.isSafeInteger(requested) && requested > 0 ? requested : 1, pages);
  const offset = (page - 1) * pageSize;
  return { query, matches, total: matches.length, pages, page, offset, rows: matches.slice(offset, offset + pageSize) };
}

export function PayrollListSearch({ path, query, params }: { path: string; query: string; params: PayrollListParams }) {
  return (
    <form className="user-top-search" role="search" action={path}>
      <MagnifyingGlass size={17} weight="duotone" aria-hidden="true" />
      <input aria-label="Tìm kiếm" name="q" type="search" placeholder="Tìm kiếm" defaultValue={query} maxLength={120} />
      {(["sort", "view", "cols", "status"] as const).map((key) => (
        typeof params[key] === "string" && params[key] ? <input key={key} type="hidden" name={key} value={params[key]} /> : null
      ))}
    </form>
  );
}

export function PayrollListLayout({ path, params, columns, info, actions, children, viewMode, tabs }: {
  path: PayrollListPath;
  params: PayrollListParams;
  columns: readonly ListColumn[];
  info: { query: string; total: number; pages: number; page: number; offset: number; rows: unknown[] };
  actions?: ReactNode;
  children: ReactNode;
  viewMode?: boolean;
  tabs?: { label: string; href: string; current: boolean }[];
}) {
  function href(page?: number) {
    return payrollListUrl(path, params, page
      ? { q: info.query, page: String(page) }
      : { q: undefined, page: undefined, departments: undefined, positions: undefined, status: undefined, match: undefined });
  }
  return (
    <main className={`${styles.workspace} ${styles.cycleList}`}>
      <div className={styles.tabs}>
        {viewMode && <PayrollShortcutMenu allHref={href()} total={info.total} />}
        {(tabs ?? [{ label: `Tất cả (${info.total})`, href: href(), current: true }]).map((tab) =>
          <a key={tab.label} className={styles.listTab} href={tab.href} aria-current={tab.current ? "page" : undefined}>{tab.label}</a>)}
      </div>
      <div className={styles.toolbar}>
        <PayrollListControls path={path} params={params} columns={columns} viewMode={viewMode} />
        <span>Hiển thị {info.total ? `${info.offset + 1} – ${info.offset + info.rows.length}` : 0} / {info.total} bản ghi</span>
        <nav className={styles.pager} aria-label="Phân trang">
          <PayrollPagePicker path={path} params={params} currentPage={info.page} pageCount={info.pages} />
          {info.page > 1 ? <a className="icon-button" href={href(info.page - 1)} aria-label="Trang trước"><CaretLeft size={16} /></a> :
            <button type="button" className="icon-button" disabled aria-label="Trang trước"><CaretLeft size={16} /></button>}
          {info.page < info.pages ? <a className="icon-button" href={href(info.page + 1)} aria-label="Trang sau"><CaretRight size={16} /></a> :
            <button type="button" className="icon-button" disabled aria-label="Trang sau"><CaretRight size={16} /></button>}
        </nav>
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
      <div className={styles.tableArea}>{children}</div>
    </main>
  );
}
