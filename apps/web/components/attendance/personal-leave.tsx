"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ModalDialog } from "@/components/ui/primitives";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import { LeaveEditHistory } from "./leave-edit-history";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";
import { Clock, PencilSimple, Reload } from "@/lib/icons";
import { recalculateLeaveAction } from "@/lib/leave-report-actions";
import type { LeaveReportRow } from "@/lib/leave-report-format";
import { LeaveEditDialog } from "./leave-report-board";
import css from "./personal-leave.module.css";

type Period = Omit<LeaveReportRow, "employee"> & {
  year: number;
  month?: number;
  prior: number;
  start: string;
  end: string;
};
type Entry = {
  date: string;
  kind: string;
  field: string;
  amount: number;
  expires: string | null;
  note: string | null;
  category: string | null;
};
export type PersonalReport = {
  canAdjust?: boolean;
  employee: LeaveReportRow["employee"] & {
    position?: string;
    jobTitle?: string;
    status: string;
  };
  policyNumber: number | null;
  calendarYear: number;
  annual: Period[];
  months: Period[];
  history: Entry[];
};
const groups = ["total", "carryover", "seniority", "annual"] as const;
const labels = ["Tổng phép", "Phép lũy kế", "Phép thâm niên", "Phép năm"];
const metrics = ["Sử dụng", "Hết hạn", "Tồn cuối"];
const status: Record<string, string> = {
  active: "Đang làm việc",
  onboarding: "Đang tiếp nhận",
  offboarding: "Đang nghỉ việc",
  resigned: "Đã nghỉ việc",
};
const date = (s: string) => s.split("-").reverse().join("/");
const balance = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const fmt = (n: number) =>
  new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(n);
function reason(entry: Entry) {
  if (entry.kind === "manual") {
    switch (entry.category) {
      case "annual": return "Sửa trực tiếp phép năm";
      case "seniority": return "Sửa trực tiếp phép thâm niên";
      case "carryover": return "Sửa trực tiếp phép lũy kế";
      case "advance": return "Sửa trực tiếp phép ứng trong tháng";
      case "used": return "Sửa trực tiếp tổng số phép đã sử dụng";
    }
  }
  if (entry.field === "expired") return "Hết hạn";
  if (entry.field === "used")
    return entry.amount > 0 ? "Hoàn phép" : "Sử dụng phép";
  if (entry.field === "carriedOver") return "Phép lũy kế";
  if (entry.category === "advance") return "Phép ứng";
  const name =
    entry.category === "seniority" || entry.kind === "seniority"
      ? "phép thâm niên"
      : "phép năm";
  return (entry.amount < 0 ? "Trừ " : "Cộng ") + name;
}
function ProfileLeaveTable({ rows, monthly }: { rows: Period[]; monthly: boolean }) {
  const type = monthly ? "tháng" : "năm";
  const hints = ["Tổng số ngày phép của kỳ", "Phép chuyển từ kỳ trước", "Phép được hưởng theo thâm niên"];
  const help = (text: string) => <span className="profile-leave-help" title={text} aria-label={text}>?</span>;
  const value = (n: number, tone?: string) => (
    <span className={"profile-leave-value profile-leave-value--" + (tone ?? (n < 0 ? "danger" : "default"))}>
      {balance.format(n)}
    </span>
  );
  return (
    <div className="profile-leave-table-shell" tabIndex={0} role="region" aria-label={"Bảng thông tin phép " + type + " có thể cuộn ngang"}>
      <table className={"profile-leave-table profile-leave-table--" + (monthly ? "month" : "year")}>
        <thead>
          <tr>
            <th rowSpan={2} scope="col">{monthly ? "Tháng" : "Năm"}</th>
            <th rowSpan={2} scope="col">Tổng tồn {help("Số ngày phép còn lại")}</th>
            {groups.map((g, i) => (
              <Fragment key={g}>
                <th scope="colgroup" colSpan={monthly && g === "seniority" ? 5 : 4}>
                  {labels[i]} {hints[i] && !(monthly && g === "seniority") && help(hints[i])}
                </th>
                {g === "total" && <th rowSpan={2} scope="col">Phép ứng</th>}
              </Fragment>
            ))}
          </tr>
          <tr>
            {groups.map(g => (
              <Fragment key={g}>
                <th scope="col">{monthly || g === "seniority" ? "Hiện tại" : "Tổng"}</th>
                {monthly && g === "seniority" && <th scope="col">Lũy kế</th>}
                {metrics.map(label => <th scope="col" key={label}>{label}</th>)}
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.start}>
              <th scope="row"><strong>{monthly ? r.month + "/" : ""}{r.year}</strong>
                <span title={date(r.start) + " - " + date(r.end)}>{date(r.start).slice(0,5)} - {date(r.end).slice(0,5)}</span>
              </th>
              <td>{value(r.remaining, "success")}</td>
              {groups.map(g => {
                const { total, used, expired, closing } = r[g];
                const split = monthly && g === "seniority";
                const color = g === "carryover" ? "purple" : g === "total" ? undefined : g;
                const endColor = g === "seniority" ? undefined : color;
                return <Fragment key={g}>
                  <td>{value(split ? total - r.prior : total, color)}</td>
                  {split && <td>{value(r.prior, color)}</td>}
                  <td>{value(used, g === "total" || g === "annual" ? "danger" : color)}</td>
                  <td>{value(expired, endColor)}</td>
                  <td>{value(closing, endColor)}</td>
                  {g === "total" && <td>{value(r.advance)}</td>}
                </Fragment>;
              })}
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={monthly ? 20 : 19}>Chưa có dữ liệu phép {type}.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export function PeriodTable({
  embedded = false,
  rows,
  monthly = false,
}: {
  rows: Period[];
  monthly?: boolean;
  embedded?: boolean;
}) {
  if (embedded) return <ProfileLeaveTable rows={rows} monthly={monthly} />;
  return (
    <section className={css.card}>
      <h2>Thông tin phép {monthly ? "tháng" : "năm"}</h2>
      <div className={monthly ? css.monthly : css.grid}>
        <table>
          <thead>
            <tr>
              <th rowSpan={2}>{monthly ? "Tháng" : "Năm"}</th>
              <th rowSpan={2}>Tổng tồn</th>
              {groups.map((g, i) => (
                <Fragment key={g}>
                  <th colSpan={monthly && g === "seniority" ? 5 : 4}>
                    {labels[i]}
                  </th>
                  {!i && <th rowSpan={2}>Phép ứng</th>}
                </Fragment>
              ))}
            </tr>
            <tr>
              {groups.map((g) => (
                <Fragment key={g}>
                  <th>{monthly || g === "seniority" ? "Hiện tại" : "Tổng"}</th>
                  {monthly && g === "seniority" && <th>Luỹ kế</th>}
                  {metrics.map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, index) => (
              <tr key={r.start} aria-current={monthly && index === 0 ? "date" : undefined}>
                <td>
                  {r.month ? r.month + "/" : ""}
                  {r.year}{monthly && index === 0 && <span title="Tháng hiện tại" aria-label="Tháng hiện tại">*</span>}
                  <small>
                    {[r.start, r.end]
                      .map((d) => (monthly ? date(d).slice(0, 5) : date(d)))
                      .join(" - ")}
                  </small>
                </td>
                <td>{fmt(r.remaining)}</td>
                {groups.map((g) => (
                  <Fragment key={g}>
                    {monthly && g === "seniority" ? (
                      <>
                        <td>{fmt(r[g].total - r.prior)}</td>
                        <td>{fmt(r.prior)}</td>
                      </>
                    ) : (
                      <td>{fmt(r[g].total)}</td>
                    )}
                    <td>{fmt(r[g].used)}</td>
                    <td>{fmt(r[g].expired)}</td>
                    <td>{fmt(r[g].closing)}</td>
                    {g === "total" && <td>{fmt(r.advance)}</td>}
                  </Fragment>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
export function Usage({ rows, embedded = false }: { rows: Entry[]; embedded?: boolean }) {
  if (embedded) return (
    <div className="profile-leave-history" role="list" aria-label="Lịch sử sử dụng phép">
      {rows.map((h, index) => {
        const positive = h.amount >= 0;
        const meta = [h.expires && "Hạn: " + date(h.expires), h.note].filter(Boolean).join(" · ");
        return (
          <article className={"profile-leave-history-item profile-leave-history-item--" + (positive ? "success" : "danger")} role="listitem" key={h.date + "-" + index}>
            <span className="profile-leave-history-marker" aria-hidden="true">{positive ? "↗" : "↘"}</span>
            <div>
              <time dateTime={h.date}>{date(h.date)}</time>
              <section className="profile-leave-history-card">
                <div><h3>{reason(h)}</h3><strong>{h.amount > 0 ? "+" : ""}{balance.format(h.amount)} Ngày</strong></div>
                {meta && <p>{meta}</p>}
              </section>
            </div>
          </article>
        );
      })}
      {!rows.length && <div role="listitem">Chưa có lịch sử sử dụng phép.</div>}
    </div>
  );
  return (
    <div className={css.history}>
      <table>
        <thead>
          <tr>
            {["TT", "Ngày", "Số lượng", "Lý do", "Ngày hết hạn", "Ghi chú"].map(
              (x) => (
                <th key={x}>{x}</th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((h, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              <td>{date(h.date)}</td>
              <td className={h.kind === "manual" ? undefined : h.amount > 0 ? css.credit : css.debit}>
                {h.kind === "manual" ? fmt(h.amount) : (h.amount > 0 ? "+" : "") + Number(h.amount.toFixed(2))} Ngày
              </td>
              <td>{reason(h)}</td>
              <td>{h.expires ? date(h.expires) : "--"}</td>
              <td>{h.note || "--"}</td>
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={6}>Không tìm thấy kết quả nào</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
export function PersonalLeave({
  data,
  canAdjust,
}: {
  data: PersonalReport;
  canAdjust: boolean;
}) {
  const { employee: e, annual, months, history, policyNumber } = data;
  const current = annual[0],
    first = months[0];
  const [tab, setTab] = useState(0),
    [activity, setActivity] = useState(false),
    [edit, setEdit] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [month, choose] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const initial = String(first.month).padStart(2, "0") + "/" + first.year;
  useEffect(() => {
    if (month && !dialog.current?.open) dialog.current?.showModal();
  }, [month]);
  const success = (msg: string) => {
    setNotice(msg);
    router.refresh();
  };
  async function calculate() {
    if (busy) return;
    if (!/^(0[1-9]|1[0-2])\/\d{4}$/.test(month)) {
      setError("Chọn tháng bắt đầu tính phép.");
      return;
    }
    const [m, y] = month.split("/").map(Number);
    if (y > first.year || (y === first.year && m > first.month!)) {
      setError("Chưa thể tính phép cho tháng tương lai.");
      return;
    }
    setBusy(true);
    try {
      const result = await recalculateLeaveAction(e.id, y, m);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      dialog.current?.close();
      choose("");
      success("Đã tính toán lại phép.");
    } catch {
      setError("Không tính lại được phép. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }
  const name = e.code + " - " + e.fullName;
  const fields = [
    [
      "Nhân sự",
      <a
        key="name"
        href={
          "/user?customMenu=employee-profile&employeeId=" +
          encodeURIComponent(e.id)
        }
      >
        {name}
      </a>,
    ],
    ["Phòng ban", e.department?.name],
    ["Tổng phép tồn đầu", balance.format(current.total.total)],
    ["Vị trí", e.position],
    ["Tổng phép sử dụng", balance.format(current.total.used)],
    ["Chức vụ", e.jobTitle],
    ["Tổng phép tồn cuối", balance.format(current.remaining)],
    [
      "Trạng thái",
      <span
        key="status"
        className={e.status === "active" ? css.active : undefined}
      >
        {status[e.status] ?? e.status}
      </span>,
    ],
    [
      "Chu kỳ phép năm " + current.year,
      date(current.start) + " - " + date(current.end),
    ],
    ["Thuộc cài đặt phép", policyNumber ? "Cài đặt " + policyNumber : "--"],
  ] as const;
  const cancel = () => {
    if (!busy) {
      dialog.current?.close();
      choose("");
    }
  };
  return (
    <main className={css.page}>
      <header className={css.toolbar}>
        <span>Chi tiết nghỉ phép của nhân sự</span>
        <ToolbarMenu>
        <button
              disabled={!canAdjust}
              onClick={() => {
                setError("");
                choose(initial);
              }}
            >
              <Reload size={16} />
              Tính toán
            </button>
            <button disabled={!canAdjust} onClick={() => setEdit(true)}>
              <PencilSimple size={16} />
              Sửa phép
            </button>
            {canAdjust && (
              <button type="button" title="Lịch sử hoạt động" onClick={() => setActivity(true)}>
                <Clock size={16} /> Lịch sử
              </button>
            )}
        </ToolbarMenu>
      </header>
      {canAdjust && activity && <LeaveEditHistory key={e.id} employee={e} close={() => setActivity(false)} />}
      <nav aria-label="Chi tiết nghỉ phép" className={css.tabs}>
        {["Thông tin chung", "Lịch sử sử dụng"].map((s, i) => (
          <button key={s} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {s}
          </button>
        ))}
      </nav>
      {notice && <div role="status">{notice}</div>}
      <div className={css.content}>
        {tab ? (
          <Usage rows={history} />
        ) : (
          <>
            <section className={css.card}>
              <h2>Thông tin nhân sự</h2>
              <dl>
                {fields.map(([label, v]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{v || "--"}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <PeriodTable rows={annual} />
            <PeriodTable rows={months} monthly />
          </>
        )}
      </div>
      {canAdjust && edit && (
        <LeaveEditDialog
          row={{ ...current, employee: e }}
          year={data.calendarYear ?? first.year}
          onClose={() => setEdit(false)}
          onDone={() => {
            setEdit(false);
            success("Đã cập nhật phép.");
          }}
        />
      )}
      {canAdjust && (
        <ModalDialog
          ref={dialog}
          title={"Tính phép nhân sự " + e.fullName}
          onCancel={(ev) => {
            ev.preventDefault();
            cancel();
          }}
          onCloseRequest={cancel}
          className={css.calculate}
        >
          <div className={css.inputs}>
            <label>
              <span>
                Nhân sự <sup>*</sup>
              </span>
              <input disabled value={name} />
            </label>
            <FormMonthPicker
              label="Tính toán lại phép cho nhân sự kể từ tháng"
              currentYear={first.year}
              value={month}
              onChange={choose}
              disabled={busy}
            />
            {error && <p role="alert">{error}</p>}
          </div>
          <footer>
            <button
              className="secondary-button"
              disabled={busy}
              onClick={cancel}
            >
              HỦY BỎ
            </button>
            <button
              className="primary-button"
              disabled={busy}
              onClick={calculate}
            >
              CẬP NHẬT
            </button>
          </footer>
        </ModalDialog>
      )}
    </main>
  );
}
