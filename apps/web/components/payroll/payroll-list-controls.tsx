import Link from "next/link";
import { CaretDown, Columns } from "@/lib/icons";
import { payrollCyclePath } from "@/lib/payroll-cycle";
import { payrollTemplatePath } from "@/lib/payroll-template";
import styles from "./payroll-list.module.css";
import { PayrollCycleColumnMenu } from "./payroll-cycle-column-menu";

export type ListColumn = { id: string; label: string; required?: boolean; optional?: boolean; unavailable?: boolean };
export const cycleColumns: readonly ListColumn[] = [
  { id: "creator", label: "Tạo bởi" },
  { id: "progress", label: "% Tính toán" },
  { id: "name", label: "Tên bảng lương", required: true },
  { id: "status", label: "Trạng thái" },
  { id: "departments", label: "Phòng ban áp dụng" },
  { id: "positions", label: "Vị trí áp dụng" },
  { id: "employees", label: "Nhân sự" },
  { id: "total", label: "Tổng tiền" },
  { id: "created", label: "Ngày tạo" },
  { id: "keyword", label: "Từ khóa", optional: true },
  { id: "branch", label: "Địa chỉ chi nhánh", optional: true, unavailable: true },
  { id: "attendance", label: "Nhân sự lấy từ bảng chấm công", optional: true, unavailable: true },
  { id: "payslip", label: "Hiển thị phiếu lương", optional: true, unavailable: true },
  { id: "aggregate", label: "Liên kết bảng tổng hợp", optional: true, unavailable: true },
  { id: "kind", label: "Hình thức lương", optional: true, unavailable: true },
  { id: "report", label: "Bảng lương lên báo cáo", optional: true, unavailable: true },
  { id: "payment", label: "Ngày chi lương", optional: true, unavailable: true },
  { id: "period", label: "Thời gian áp dụng", optional: true },
  { id: "template", label: "Loại bảng lương", optional: true },
];

export const templateColumns: readonly ListColumn[] = [
  { id: "creator", label: "Người tạo" },
  { id: "code", label: "Mã loại bảng lương" },
  { id: "name", label: "Tên bảng lương", required: true },
  { id: "keyword", label: "Từ khóa đại diện" },
  { id: "departments", label: "Phòng ban áp dụng" },
  { id: "positions", label: "Vị trí áp dụng" },
  { id: "managers", label: "Người quản lý" },
  { id: "followers", label: "Người theo dõi" },
  { id: "version", label: "Phiên bản", optional: true },
  { id: "status", label: "Trạng thái", optional: true },
  { id: "updated", label: "Cập nhật", optional: true }
];
export const listSorts = [
  { value: "newest", label: "Mới nhất trước" },
  { value: "oldest", label: "Cũ nhất trước" },
  { value: "name", label: "Tên từ A đến Z" }
] as const;

export const listViews = [
  { value: "full", label: "Mặc định" },
  { value: "slide", label: "Trượt qua" },
  { value: "split", label: "Chia đôi" }
] as const;

export type PayrollListParams = { q?: string; page?: string; sort?: string; view?: string; cols?: string; departments?: string; positions?: string; status?: string; match?: string };
export type PayrollListPath = typeof payrollCyclePath | typeof payrollTemplatePath;

export function listView(value?: string) {
  return listViews.find((view) => view.value === value)?.value ?? "full";
}

export function visibleListColumns(all: readonly ListColumn[], raw?: string) {
  const defaults = all.filter((column) => !column.optional && !column.unavailable);
  if (!raw || typeof raw !== "string") return defaults;
  const byId = new Map(all.filter(({ unavailable }) => !unavailable).map((column) => [column.id, column]));
  const selected = [...new Set(raw.split(","))].flatMap((id) => byId.get(id) ?? []);
  if (!selected.length) return defaults;
  const required = all.filter((column) => column.required && !selected.includes(column));
  return [...selected, ...required];
}

export function payrollListUrl<Path extends PayrollListPath>(path: Path, params: PayrollListParams, overrides: PayrollListParams = {}) {
  const query = new URLSearchParams();
  const values = { ...params, ...overrides };
  for (const key of ["q", "page", "sort", "cols", "view", "departments", "positions", "status", "match"] as const) {
    const value = values[key];
    if (typeof value === "string" && value) query.set(key, value);
  }
  return query.size ? `${path}?${query}` as const : path;
}

export function payrollFilterValues(value: string | undefined): string[] {
  if (typeof value !== "string" || value.length > 3000) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string").slice(0, 50) : [];
  } catch {
    return [];
  }
}

export function PayrollPagePicker({ path, params, currentPage, pageCount }: {
  path: PayrollListPath; params: PayrollListParams; currentPage: number; pageCount: number;
}) {
  return <details className={styles.menu} key={currentPage}>
      <summary className={styles.pageSelect} aria-label="Chọn trang">Trang: {String(currentPage).padStart(2, "0")} / {String(pageCount).padStart(2, "0")} <CaretDown size={13} /></summary>
      <div className={styles.options}>
        {Array.from({ length: pageCount }, (_, index) => index + 1).map((page) => (
          <Link key={page} href={payrollListUrl(path, params, { page: String(page) })} scroll={false} aria-current={page === currentPage ? "page" : undefined}>Trang {page}</Link>
        ))}
      </div>
  </details>;
}

export function PayrollListControls({ path, params, columns, viewMode }: {
  path: PayrollListPath; params: PayrollListParams; columns: readonly ListColumn[]; viewMode?: boolean;
}) {
  return (
    <>
      {viewMode ? <PayrollCycleColumnMenu columns={columns} visible={visibleListColumns(columns, params.cols).map(({ id }) => id)}
        baseUrl={payrollListUrl(path, params)} sorts={listSorts.map(({ value, label }) => ({
          label, href: payrollListUrl(path, params, { sort: value, page: undefined }), current: value === (params.sort ?? "newest")
        }))} /> : <details className={styles.menu} key={`${params.sort}:${params.cols}`}>
        <summary aria-label="Sắp xếp và chọn cột" title="Sắp xếp và chọn cột"><Columns size={17} /></summary>
        <div className={styles.options}>
          <strong>Sắp xếp danh sách</strong>
          {listSorts.map(({ value, label }) => (
            <Link key={value} href={payrollListUrl(path, params, { sort: value, page: undefined })} scroll={false} aria-current={value === (params.sort ?? "newest") ? "true" : undefined}>{label}</Link>
          ))}
          <PayrollColumnChoices path={path} params={params} columns={columns} />
        </div>
      </details>}
      {viewMode && <details className={styles.menu} key={params.view}>
        <summary aria-label="Chọn kiểu xem" title="Chọn kiểu xem"><Columns size={17} /></summary>
        <div className={styles.options}>
          <strong>Chọn kiểu xem</strong>
          {listViews.map(({ value, label }) => (
            <Link key={value} href={payrollListUrl(path, params, { view: value })} scroll={false} aria-current={value === listView(params.view) ? "true" : undefined}>{label}</Link>
          ))}
        </div>
      </details>}
    </>
  );
}

function PayrollColumnChoices({ path, params, columns }: {
  path: PayrollListPath; params: PayrollListParams; columns: readonly ListColumn[];
}) {
  const visible = visibleListColumns(columns, params.cols);
  return (
    <>
      <strong>Chọn cột hiển thị</strong>
      {columns.map((column) => {
        const active = visible.includes(column);
        const next = active ? visible.filter(({ id }) => id !== column.id) : [...visible, column];
        return column.required ? <span key={column.id} className={styles.requiredColumn} aria-label={`${column.label}, luôn hiển thị`}>✓ {column.label}</span> :
          <Link key={column.id} href={payrollListUrl(path, params, { cols: next.map(({ id }) => id).join(",") })} scroll={false}
            aria-label={`${active ? "Ẩn" : "Hiện"} cột ${column.label}`}><span className={styles.check}>{active ? "✓" : ""}</span>{column.label}</Link>;
      })}
      <Link href={payrollListUrl(path, params, { cols: undefined })} scroll={false}>Khôi phục cột mặc định</Link>
    </>
  );
}
