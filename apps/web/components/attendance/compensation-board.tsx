"use client";
import { readCriteria, matches } from "./days-off-search";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { GearSix, List, Plus, Reload, UploadSimple } from "@/lib/icons";
import { changeCompensation } from "@/lib/compensatory-actions";
import { LeavePeriodPicker } from "./leave-report-board";
import { DaysOffModal, DaysOffExport, displayDate, RowActions, useDaysOffPage } from "./days-off-ui";
import { CompensationImport } from "./compensation-import";
import ui from "./leave-reports.module.css";
import s from "./days-off.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";
type Numbers = {
  total: number;
  opening: number;
  actual: number;
  used: number;
  added: number;
  expired: number;
  advance: number;
};
type Period = Numbers & { closed: boolean; month?: number };
type Staff = {
  id: string;
  code: string;
  fullName: string;
  department: { name: string } | null;
  position: { name: string } | null;
  jobTitle: { name: string } | null;
  status: string;
  endDate?: string | null;
};
type Item = Period & { employee: Staff; editable: boolean };
export type CompensationReport = {
  year: number;
  month?: number;
  today: string;
  admin: boolean;
  canClose: boolean;
  canImport: boolean;
  configured: boolean;
  items: Item[];
  months: Period[];
  history: {
    date: string;
    field: string;
    minutes: number;
    manual?: boolean;
    imported?: boolean;
    reasonCode?: string;
    note?: string;
    createdAt?: string;
    actor?: string | null;
    expires?: string | null;
  }[];
};
const adjustmentReasons = [
  { value: "manual", label: "Thủ công" },
  { value: "attendance", label: "Chấm công" },
  { value: "compensatory", label: "Đơn nghỉ bù" },
  { value: "absence", label: "Đơn vắng mặt" },
  { value: "overtime", label: "Đơn làm thêm" },
  { value: "shift_extension", label: "Đơn tăng ca" },
  { value: "other", label: "Khác" },
];
const names = {
  total: "Tổng tồn",
  opening: "Tồn đầu tháng",
  actual: "Tồn thực tế",
  used: "Sử dụng",
  added: "Số giờ thêm",
  expired: "Hết hạn",
  advance: "Ứng",
};
const annual = ["total", "actual", "used", "added", "expired", "advance"] as const;
const monthly = ["total", "opening", "used", "added", "expired", "actual", "advance"] as const;
const round = (n: number) => (Math.sign(n) * Math.round((Math.abs(n) + Number.EPSILON) * 10)) / 10;
const path = "/user/attendance/compensatory";
const lockText = (r: Period) => (r.closed ? "Đã chốt" : "Chưa chốt");
const workerStatus: Record<string, string> = {
  active: "Đang làm việc",
  onboarding: "Đang tiếp nhận",
  offboarding: "Đang nghỉ việc",
  resigned: "Đã nghỉ việc",
};
const settings = (
  <Link href="/user/attendance/settings/compensatory">
    <GearSix size={16} />
    Cài đặt
  </Link>
);
function PeriodTable({ rows, months = false }: { rows: { year: number; row: Period }[]; months?: boolean }) {
  const keys = months ? monthly : annual;
  return (
    <div className={s.scroll}>
      <table className={s.grid}>
        <thead>
          <tr>
            <th>{months ? "Tháng" : "Năm"}</th>
            {keys.map((k) => (
              <th key={k}>{names[k]}</th>
            ))}
            {months && <th>Chốt</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ year, row }) => (
            <tr key={year + "-" + row.month}>
              <td>
                {months ? row.month + "/" : ""}
                {year}
              </td>
              {keys.map((k) => (
                <td className={s.num} key={k}>
                  {round(row[k])}
                </td>
              ))}
              {months && <td>{lockText(row)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const createdTime = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
});

function Detail({ data, previous }: { data: CompensationReport; previous?: CompensationReport }) {
  const [history, setHistory] = useState(false);
  const { pager, visible } = useDaysOffPage(data.history);
  const e = data.items[0].employee;
  const info = [
    ["Nhân sự", e.fullName],
    ["Phòng ban", e.department?.name],
    ["Vị trí", e.position?.name],
    ["Chức vụ", e.jobTitle?.name],
    ["Trạng thái", workerStatus[e.status] ?? e.status],
  ];
  const reports = [data, ...(previous?.items.length ? [previous] : [])];
  const reasons: Record<string, string> = {
    used: "Nghỉ bù",
    carriedOver: "Chuyển năm",
    adjusted: "Điều chỉnh / Làm thêm",
    expired: "Hết hạn",
    entitled: "Được hưởng",
  };
  return (
    <div className={s.panel}>
      <div className={s.tabs} role="tablist">
        {["Thông tin chung", "Lịch sử nghỉ bù"].map((t, i) => (
          <button key={t} role="tab" aria-selected={history === !!i} onClick={() => setHistory(!!i)}>
            {t}
          </button>
        ))}
      </div>
      {!history ? (
        <>
          <h3>Thông tin nhân sự</h3>
          <dl className={s.details}>
            {info.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value || "--"}</dd>
              </div>
            ))}
          </dl>
          <h3>Thông tin nghỉ bù năm</h3>
          <PeriodTable rows={reports.map((r) => ({ year: r.year, row: r.items[0] }))} />
          <br />
          <h3>Thông tin nghỉ bù tháng</h3>
          <PeriodTable
            months
            rows={reports.flatMap((r) => r.months.map((row) => ({ year: r.year, row }))).slice(0, 13)}
          />
        </>
      ) : (
        <div className={s.scroll}>
          {pager}
          <table className={s.grid}>
            <thead>
              <tr>
                <th>Số giờ còn</th>
                <th>Lý do</th>
                <th>Ghi chú</th>
                <th>Ngày</th>
                <th>Ngày hết hạn</th>
                <th>Ngày tạo</th>
                <th>Người tạo</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r, i) => {
                const hours = Math.round((["used", "expired"].includes(r.field) ? -1 : 1) * r.minutes * 100 / 60) / 100;
                return (
                  <tr key={i}>
                    <td>{hours > 0 ? "+" : ""}{hours}</td>
                    <td>
                      {adjustmentReasons.find(o => o.value === r.reasonCode)?.label ??
                        (r.manual ? "Thủ công" : r.imported ? "Import" : (reasons[r.field] ?? r.field))}
                    </td>
                    <td>{r.note || "--"}</td>
                    <td>{displayDate(r.date)}</td>
                    <td>{r.expires ? displayDate(r.expires) : "--"}</td>
                    <td>{r.createdAt ? createdTime.format(new Date(r.createdAt)) : "--"}</td>
                    <td>{r.actor || "--"}</td>
                  </tr>
                );
              })}
              {!data.history.length && (
                <tr>
                  <td colSpan={7} className={s.empty}>
                    Chưa có lịch sử nghỉ bù đến hết năm {data.year}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
type Operation = { kind: "adjust" | "close" | "reopen"; ids: string[] };
function ChangeDialog({
  operation,
  data,
  close,
}: {
  operation: Operation;
  data: CompensationReport;
  close: () => void;
}) {
  const { year, month, today } = data;
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [kind, setKind] = useState<"add" | "use" | "">("");
  const [reasonCode, setReasonCode] = useState("manual");
  const [date, setDate] = useState(today.startsWith(year + "-") ? today : year + "-12-31");
  const [operationId] = useState(() => crypto.randomUUID());
  const router = useRouter();
  const adjustment = operation.kind === "adjust";
  const quick = adjustment && !operation.ids.length;
  const [employee, setEmployee] = useState("");
  const [search, find] = useState("");
  const staff = data.items
    .filter((r) => r.editable)
    .map((r) => ({ value: r.employee.id, label: r.employee.code + " · " + r.employee.fullName }))
    .filter((o) => o.label.toLowerCase().includes(search.toLowerCase()))
    .slice(0, 50);
  const title = adjustment ? "Thêm lịch sử Nghỉ bù" : operation.kind === "close" ? "Chốt" : "Hoàn chốt";
  return (
    <DaysOffModal title={title} close={() => !busy && close()}>
      <form
        className={s.form}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = new FormData(e.currentTarget);
          if (quick && !employee) return setError("Chọn nhân sự.");
          const action = operation.kind === "adjust" ? (quick ? "add" : kind) : operation.kind;
          if (!action) return setError("Chọn kiểu tăng hoặc sử dụng.");
          if (adjustment && !reasonCode) return setError("Chọn lý do.");
          setBusy(true);
          try {
            const result = await changeCompensation({
              operationId,
              employeeIds: quick ? [employee] : operation.ids,
              action,
              date: adjustment ? date : year + "-" + String(month).padStart(2, "0") + "-01",
              ...(adjustment ? { reasonCode, hours: Number(form.get("hours")), note: String(form.get("note") ?? "") } : {}),
            });
            if (!result.ok) return setError(result.error);
            router.refresh();
            close();
          } catch {
            setError("Không thể lưu. Vui lòng kiểm tra lại kết nối.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {quick ? (
          <>
            <label>
              Nhân sự *
              <input
                aria-label="Tìm nhân sự"
                placeholder="Tìm theo tên hoặc mã nhân sự"
                value={search}
                onChange={(e) => {
                  find(e.target.value);
                  setEmployee("");
                }}
              />
            </label>
            {!employee && (
              <div className={s.scroll} style={{ maxHeight: 160 }}>
                {staff.map((o) => (
                  <button
                    style={{ display: "block", padding: 6 }}
                    type="button"
                    key={o.value}
                    onClick={() => {
                      setEmployee(o.value);
                      find(o.label);
                    }}
                  >
                    {o.label}
                  </button>
                ))}
                {!staff.length && "Không có kết quả"}
              </div>
            )}
            <label>
              Số giờ *<input name="hours" type="number" step=".01" min=".01" max="9999" required />
            </label>
          </>
        ) : adjustment ? (
          <>
            <div className={s.fields}>
              <div className={s.field}>
                <span>Kiểu *</span>
                <FormSelect
                  floating
                  ariaLabel="Kiểu"
                  menuLabel="Kiểu"
                  placeholder="Chọn kiểu"
                  value={kind}
                  onValueChange={(v) => setKind(v === "use" || v === "add" ? v : "")}
                  options={[
                    { label: "Tăng", value: "add" },
                    { label: "Sử dụng", value: "use" },
                  ]}
                />
              </div>
              <div className={s.field}>
                <span>Lý do *</span>
                <FormSelect
                  floating
                  ariaLabel="Lý do"
                  menuLabel="Lý do"
                  placeholder="Chọn lý do"
                  value={reasonCode}
                  onValueChange={setReasonCode}
                  options={adjustmentReasons}
                />
              </div>
              <label>
                Số giờ *<input type="number" name="hours" min="0.01" max="9999" step="0.01" required />
              </label>
              <div className={s.field}>
                <span>Ngày tính *</span>
                <FormDatePicker
                  floating
                  ariaLabel="Ngày tính"
                  placeholder="dd/mm/yyyy"
                  value={date}
                  min={year + "-01-01"}
                  max={today.slice(0, 4) === String(year) ? today : year + "-12-31"}
                  onValueChange={setDate}
                  required
                />
              </div>
            </div>
            <label>
              Ghi chú
              <textarea name="note" maxLength={500} />
            </label>
          </>
        ) : (
          <p>
            {title} quỹ nghỉ bù tháng {month}/{year} cho {operation.ids.length} nhân sự?
          </p>
        )}
        {error && (
          <span className={s.error} role="alert">
            {error}
          </span>
        )}
        <footer className={s.footer}>
          <button type="submit" disabled={busy}>
            CẬP NHẬT
          </button>
          <button type="button" disabled={busy} onClick={close}>
            HỦY BỎ
          </button>
        </footer>
      </form>
    </DaysOffModal>
  );
}
export function CompensationBoard({
  data,
  person,
  q,
  previous,
  filter,
  add,
}: {
  filter?: string;
  add?: boolean;
  data: CompensationReport;
  person?: string;
  q?: string;
  previous?: CompensationReport;
}) {
  const router = useRouter(),
    [pending, startTransition] = useTransition();
  const { year, month, today } = data;
  const filters = readCriteria(filter ?? "");

  const items = filter
    ? data.items.filter(({ employee: e }) =>
        matches(
          filters,
          {
            search: e.code + " " + e.fullName,
            dept: e.department?.name ?? "",
            position: e.position?.name ?? "",
            status: workerStatus[e.status] ?? e.status,
            end: e.endDate?.slice(0, 10) ?? "",
          },
          q ?? "",
        ),
      )
    : data.items;
  const [selection, setSelection] = useState<string[]>([]);
  const [operation, setOperation] = useState<Operation | null>(
    add && data.items.some((r) => r.editable) ? { kind: "adjust", ids: [] } : null,
  );
  const [transfer, setTransfer] = useState<"import" | "opening" | "history" | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; r: Item } | null>(null);
  const { pager, visible, start } = useDaysOffPage(items);
  const keys = month ? monthly : annual;
  const headers = ["STT", "Mã", "Nhân sự", "Phòng ban", ...keys.map((k) => names[k]), ...(month ? ["Chốt"] : [])];
  const href = (y: number, m?: number, id?: string) =>
    `${path}?${new URLSearchParams({ year: String(y), ...(m ? { month: String(m) } : {}), ...(id ? { employeeId: id } : q ? { q } : {}) })}` as const;
  const current = year + "-" + String(month).padStart(2, "0");
  const canClose = !!month && data.canClose && current <= today.slice(0, 7);
  const editablePage = visible.filter((r) => r.editable);
  const selected = selection.length ? items.filter((r) => selection.includes(r.employee.id)) : visible;
  const title = person
    ? "Chi tiết nghỉ bù của nhân sự"
    : month
      ? "Bảng nghỉ bù từ 01/" +
        current.slice(5) +
        "/" +
        year +
        " đến " +
        displayDate(new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10))
      : "Bảng nghỉ bù năm " + year;
  const recalc = () => startTransition(() => router.refresh());
  function closeButton(kind: "close" | "reopen", rows: Item[]) {
    const ids = rows.filter((r) => r.editable && r.closed === (kind === "reopen")).map((r) => r.employee.id);
    return (
      <button onClick={() => setOperation({ kind, ids })} disabled={!ids.length || ids.length > 200}>
        {kind === "close" ? "Chốt" : "Hoàn chốt"}
      </button>
    );
  }
  if (!data.configured)
    return (
      <main className={ui.page}>
        <div className={s.panel}>
          Chưa cấu hình quỹ nghỉ bù. {data.admin ? settings : "Liên hệ quản trị viên để thiết lập quỹ."}
        </div>
      </main>
    );
  if (transfer) return <CompensationImport mode={transfer} year={year} close={() => setTransfer(null)} />;
  return (
    <main className={ui.page + " " + s.wrap}>
      <header className={ui.toolbar}>
        <strong>{title}</strong>
        <ToolbarMenu className={ui.toolbarActions}>
          {person ? (
            <>
              <button disabled={pending} onClick={recalc}>
                <Reload size={16} />
                {pending ? "Đang tính…" : "Tính toán"}
              </button>
              {items[0]?.editable && year <= Number(today.slice(0, 4)) && (
                <button onClick={() => setOperation({ kind: "adjust", ids: [person] })}>
                  <Plus size={16} />
                  Tăng/giảm
                </button>
              )}
            </>
          ) : (
            <>
              {canClose && (
                <>
                  {closeButton("close", selected)}
                  {closeButton("reopen", selected)}
                </>
              )}
              {!month && data.canImport && (
                <details>
                  <summary>
                    <UploadSimple size={16} />
                    Import
                  </summary>
                  <div>
                    <button onClick={() => setTransfer("import")}>Import nghỉ bù</button>
                    <button onClick={() => setTransfer("opening")}>Import tồn đầu kỳ</button>
                    <button onClick={() => setTransfer("history")}>Lịch sử import nghỉ bù</button>
                  </div>
                </details>
              )}
              <DaysOffExport
                name={"Bảng nghỉ bù " + (month ? current : year)}
                headers={headers}
                rows={(selection.length ? selected : items).map((r, i) => [
                  i + 1,
                  r.employee.code,
                  r.employee.fullName,
                  r.employee.department?.name ?? "",
                  ...keys.map((k) => round(r[k])),
                  ...(month ? [lockText(r)] : []),
                ])}
              />
            </>
          )}
          <LeavePeriodPicker year={year} month={month} onChange={(y, m) => router.push(href(y, m, person))} />
          <Link href={href(year, person || month ? undefined : Number(today.slice(5, 7)))}>
            <List size={16} />
            Xem theo {person || month ? "năm" : "tháng"}
          </Link>
          {!person && data.admin && settings}
        </ToolbarMenu>
      </header>
      {person ? (
        <Detail data={data} previous={previous} />
      ) : (
        <>
          {pager}
          <div className={ui.tableMat}>
            <div className={ui.tableScroll}>
              <table className={s.grid}>
                <thead>
                  <tr>
                    {headers.map((h, i) => (
                      <th key={h}>
                        {!i && canClose && (
                          <input
                            type="checkbox"
                            aria-label="Chọn trang"
                            disabled={!editablePage.length}
                            checked={
                              editablePage.length > 0 && editablePage.every((r) => selection.includes(r.employee.id))
                            }
                            onChange={(e) =>
                              setSelection(e.target.checked ? editablePage.map((r) => r.employee.id) : [])
                            }
                          />
                        )}
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r, i) => {
                    const e = r.employee,
                      url = href(year, undefined, e.id);
                    return (
                      <tr
                        key={e.id}
                        onContextMenu={(ev) => {
                          ev.preventDefault();
                          setMenu({ r, x: ev.clientX, y: ev.clientY });
                        }}
                      >
                        <td>
                          {canClose && (
                            <input
                              type="checkbox"
                              disabled={!r.editable}
                              aria-label={"Chọn " + e.code}
                              checked={selection.includes(e.id)}
                              onChange={(ev) =>
                                setSelection(
                                  ev.target.checked ? [...selection, e.id] : selection.filter((id) => id !== e.id),
                                )
                              }
                            />
                          )}
                          {start + i + 1}
                        </td>
                        <td>
                          <Link href={url}>{e.code}</Link>
                        </td>
                        <td>
                          <Link href={url}>{e.fullName}</Link>
                        </td>
                        <td>{e.department?.name || "--"}</td>
                        {keys.map((k) => (
                          <td className={s.num} key={k}>
                            {round(r[k])}
                          </td>
                        ))}
                        {month && <td>{lockText(r)}</td>}
                      </tr>
                    );
                  })}
                  {!visible.length && (
                    <tr>
                      <td colSpan={headers.length} className={s.empty}>
                        Không tìm thấy nhân sự.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {operation && (
        <ChangeDialog
          operation={operation}
          data={data}
          close={() => {
            setOperation(null);
            if (add) router.replace(path);
          }}
        />
      )}
      {menu && (
        <RowActions x={menu.x} y={menu.y} close={() => setMenu(null)}>
          <button onClick={recalc}>Tính toán lại phép bù của {month ? "tháng" : "năm"}</button>
          {canClose && menu.r.editable && closeButton(menu.r.closed ? "reopen" : "close", [menu.r])}
        </RowActions>
      )}
    </main>
  );
}
