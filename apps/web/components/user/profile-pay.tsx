"use client";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { ArrowSquareOut, CalendarBlank, CaretDown, CurrencyDollar } from "@/lib/icons";
import { ModalDialog } from "@/components/ui/primitives";
import { CollapseButton } from "./collapse-button";
import css from "./profile-detail.module.css";

export type Payment = {
  id: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  net: string;
  status?: string;
  gross?: string | null;
  currency: string;
};
export type Settlement = { date: string; amount: number };
function totals(rows: Payment[]) {
  const groups = new Map<string, number>();
  for (const row of rows) {
    const value = Number(row.net);
    if (row.net == null || !Number.isFinite(value)) continue;
    groups.set(row.currency, (groups.get(row.currency) ?? 0) + value);
  }
  return (
    [...groups].map(([currency, value]) => value.toLocaleString("vi-VN") + " " + currency).join(" · ") || "--"
  );
}
function YearPanel({
  label,
  year,
  years,
  children,
}: {
  label: string;
  year: number;
  years: number[];
  children: (year: number) => ReactNode;
}) {
  const [current, setCurrent] = useState(year),
    [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <section className="employee-profile-panel" aria-label={label}>
      <header className="employee-profile-panel-header">
        <h2>
          {label} {current}
        </h2>
        <div className="employee-profile-panel-actions">
          <div
            ref={ref}
            className={css.anchor}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
            }}
          >
            <button
              type="button"
              className="icon-button"
              title="Chọn năm"
              aria-label={"Chọn năm " + label}
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              <CalendarBlank size={16} />
            </button>
            {open && (
              <div className={css.pop}>
                {years.map((y) => (
                  <button
                    type="button"
                    key={y}
                    aria-pressed={current === y}
                    onClick={() => {
                      setCurrent(y);
                      setOpen(false);
                    }}
                  >
                    {y}
                  </button>
                ))}
              </div>
            )}
          </div>
          <CollapseButton label={label} />
        </div>
      </header>
      {children(current)}
    </section>
  );
}
function PaymentDetail({ rows, title, close }: { rows: Payment[]; title: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <ModalDialog
      ref={ref}
      title={title}
      onCloseRequest={close}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className={css.list}>
        {rows.map((row) => (
          <div key={row.id}>
            <span>
              {row.name}
              <small>
                {[row.periodStart, row.periodEnd]
                  .map((s) => s.slice(0, 10).split("-").reverse().join("/"))
                  .join(" – ")}
              </small>
            </span>
            <strong>{totals([row])}</strong>
          </div>
        ))}
        {!rows.length && <p>Chưa có phiếu lương được phép xem trong tháng này.</p>}
        <div>
          Tổng thu nhập{" "}
          <strong>
            {rows.length && rows.every((r) => r.gross != null)
              ? totals(rows.map((r) => ({ ...r, net: r.gross! })))
              : "--"}
          </strong>
        </div>
        <div>
          Tổng thực nhận <strong>{totals(rows)}</strong>
        </div>
      </div>
    </ModalDialog>
  );
}
function SalaryMetric({ tone, children }: { tone: "info" | "success" | "danger"; children: ReactNode }) {
  const Icon = tone === "info" ? CurrencyDollar : ArrowSquareOut;
  return (
    <div className="profile-allowance-metric">
      <span className={"profile-finance-icon profile-finance-icon--" + tone}>
        <Icon size={22} weight="duotone" aria-hidden="true" />
      </span>
      <strong>{children}</strong>
    </div>
  );
}

function SalaryYear({ year, initial, children }: { year: number; initial: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initial);
  return (
    <article className={"profile-allowance-history-year" + (open ? " is-open" : "")}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Năm {year}</span>
        <CaretDown
          size={16}
          weight="bold"
          style={{ transform: open ? "rotate(180deg)" : undefined }}
          aria-hidden="true"
        />
      </button>
      {open && <div className="profile-allowance-history-list">{children}</div>}
    </article>
  );
}

export function ProfilePay({
  year,
  rows,
  error,
  rewards,
  penalties,
  children,
}: {
  year: number;
  rows: Payment[];
  error?: string;
  rewards: Settlement[] | null;
  penalties: Settlement[] | null;
  children: ReactNode;
}) {
  const [month, setMonth] = useState("");
  const years = [
    ...new Set([
      ...Array.from({ length: 6 }, (_, i) => year - i),
      ...rows.map((r) => Number(r.periodStart.slice(0, 4))),
      ...[...(rewards ?? []), ...(penalties ?? [])].map((r) => Number(r.date.slice(0, 4))),
    ]),
  ].sort((a, b) => b - a);
  const byDate = (date: string | number) => rows.filter((r) => r.periodStart.startsWith(String(date)));
  const key = (y: number, m: number) => y + "-" + String(m).padStart(2, "0");
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const panel = { year, years };
  const amount = (list: Payment[]) => list.reduce((sum, r) => sum + Number(r.net), 0);
  function chart(y: number) {
    const currencies = [...new Set(byDate(y).map((r) => r.currency))];
    if (!currencies.length) currencies.push("");
    return currencies.map((currency) => {
      const data = months.map((m) => byDate(key(y, m)).filter((r) => r.currency === currency));
      const values = data.map(amount);
      const low = Math.min(0, ...values),
        high = Math.max(0, ...values);
      const range = high - low || 1;
      const step = 10 ** Math.floor(Math.log10(range / 5));
      const interval = Math.ceil(range / 5 / step) * step;
      const bottom = Math.floor(low / interval) * interval;
      const count = Math.max(5, Math.ceil((high - bottom) / interval));
      const x = (i: number) => 96 + (i * 984) / 11;
      const pos = (n: number) => 258 - ((n - bottom) * 216) / (count * interval);
      const points = values.map((v, i) => [x(i), pos(v)]);
      // A missing payslip breaks the line. Only a published zero belongs on the baseline.
      const segments: { start: number; end: number; path: string }[] = [];
      points.forEach(([px, py], i) => {
        if (!data[i].length) return;
        if (!data[i - 1]?.length) {
          segments.push({ start: px, end: px, path: `M${px} ${py}` });
          return;
        }
        const run = segments[segments.length - 1];
        run.end = px;
        run.path += ` C${px - 45} ${points[i - 1][1]} ${px - 45} ${py} ${px} ${py}`;
      });
      const axis = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 });
      return (
        <div className="profile-allowance-chart" key={currency}>
          <svg
            viewBox="0 0 1120 320"
            role="group"
            aria-label={`Biểu đồ tổng quan lương thực nhận năm ${y} ${currency}`}
          >
            {points.map(([px]) => (
              <line key={px} className="profile-allowance-chart-grid" x1={px} x2={px} y1="40" y2="268" />
            ))}
            {currency && (
              <text className="profile-allowance-chart-label" x="12" y="20">
                {currency}
              </text>
            )}
            {Array.from({ length: count + 1 }, (_, i) => bottom + i * interval).map((v) => (
              <text className="profile-allowance-chart-label" x="12" y={pos(v) + 4} key={v}>
                {axis.format(v)}
              </text>
            ))}
            {segments.map(({ start, end, path }) => (
              <g key={start}>
                <path className="profile-allowance-chart-area" d={path + ` L${end} ${pos(0)} L${start} ${pos(0)} Z`} />
                <path className="profile-allowance-chart-line" d={path} />
              </g>
            ))}
            {points.map(([px, py], i) => (
              <g key={px}>
                <text className="profile-allowance-chart-month" x={px} y="294">
                  Th.{i + 1}
                </text>
                {data[i].length > 0 && (
                  <g
                    role="button"
                    tabIndex={0}
                    className={css.point}
                    aria-label={`Tháng ${i + 1} · ${totals(data[i])}`}
                    onClick={() => setMonth(key(y, i + 1))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setMonth(key(y, i + 1));
                      }
                    }}
                  >
                    <title>{totals(data[i])}</title>
                    <circle className="profile-allowance-chart-dot" cx={px} cy={py} r="4" />
                    <rect x={px - 34} y="32" width="68" height="240" fill="transparent" />
                  </g>
                )}
              </g>
            ))}
          </svg>
        </div>
      );
    });
  }
  function settled(list: Settlement[], y: number) {
    const subset = list.filter((x) => x.date.startsWith(String(y)));
    return subset.length ? subset.reduce((sum, x) => sum + x.amount, 0).toLocaleString("vi-VN") + " VND" : "--";
  }
  const historyYears = years.filter((y) => byDate(y).length || (y <= year && y >= year - 2));
  function historyMonth(y: number, m: number) {
    const list = byDate(key(y, m));
    if (!list.length) return null;
    const previous = byDate(m === 1 ? key(y - 1, 12) : key(y, m - 1));
    const comparable = previous.length > 0 && [...list, ...previous].every((r) => r.currency === list[0].currency);
    const delta = comparable ? amount(list) - amount(previous) : 0;
    const direction = delta > 0 ? "up" : "down";
    return (
      <button key={m} type="button" className="profile-allowance-history-row" onClick={() => setMonth(key(y, m))}>
        <span>Tháng {m}</span>
        <strong className={delta ? `profile-allowance-trend profile-allowance-trend--${direction}` : undefined}>
          {!!delta && <span aria-hidden="true">{delta > 0 ? "↗" : "↘"}</span>}
          {totals(list)}
        </strong>
      </button>
    );
  }
  return (
    <section className={"employee-profile-allowance-grid " + css.pay} aria-label="Lương và phụ cấp">
      <div className="employee-profile-column">
        {error ? (
          <p className="account-api-banner" role="status">
            {error}
          </p>
        ) : (
          <YearPanel {...panel} label="Tổng quan lương">
            {chart}
          </YearPanel>
        )}
        {children}
        {!error && (
          <YearPanel {...panel} label="Lương thực nhận">
            {(y) => (
              <div className="profile-allowance-month-grid">
                {months.map((m) => {
                  const list = byDate(key(y, m));
                  return (
                    <article className={"profile-allowance-month-cell " + css.month} key={m}>
                      <h3>
                        <button type="button" onClick={() => setMonth(key(y, m))}>
                          Tháng {m}
                        </button>
                      </h3>
                      {list.length > 0 && <strong>{totals(list)}</strong>}
                    </article>
                  );
                })}
              </div>
            )}
          </YearPanel>
        )}
      </div>
      <aside className="employee-profile-column" aria-label="Tổng hợp và lịch sử lương">
        {!error && (
          <YearPanel {...panel} label="Tổng lương thực nhận">
            {(y) => <SalaryMetric tone="info">{totals(byDate(y))}</SalaryMetric>}
          </YearPanel>
        )}
        {rewards && (
          <YearPanel {...panel} label="Tổng tiền thưởng đã nhận">
            {(y) => <SalaryMetric tone="success">{settled(rewards, y)}</SalaryMetric>}
          </YearPanel>
        )}
        {penalties && (
          <YearPanel {...panel} label="Tổng tiền đã bị phạt">
            {(y) => <SalaryMetric tone="danger">{settled(penalties, y)}</SalaryMetric>}
          </YearPanel>
        )}
        {!error && (
          <section className="employee-profile-panel">
            <header className="employee-profile-panel-header">
              <h2>Lịch sử lương thực nhận</h2>
              <CollapseButton label="Lịch sử lương thực nhận" />
            </header>
            <div className="profile-allowance-history">
              {historyYears.map((y, i) => (
                <SalaryYear year={y} key={y} initial={i === 0}>
                  {byDate(y).length ? (
                    [...months].reverse().map((m) => historyMonth(y, m))
                  ) : (
                    <p className={css.empty}>Chưa có phiếu lương trong năm.</p>
                  )}
                </SalaryYear>
              ))}
            </div>
          </section>
        )}
      </aside>
      {month && (
        <PaymentDetail
          rows={byDate(month)}
          title={"Lương thực nhận " + month.split("-").reverse().join("/")}
          close={() => setMonth("")}
        />
      )}
    </section>
  );
}
