"use client";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { CalendarBlank, CaretDown } from "@/lib/icons";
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
  function chart(y: number) {
    const currencies = [...new Set(byDate(y).map((r) => r.currency))];
    if (!currencies.length) return <p className={css.empty}>Chưa có phiếu lương trong năm.</p>;
    return currencies.map((currency) => {
      const points = months.map((m) => byDate(key(y, m)).filter((p) => p.currency === currency));
      const numbers = points.map((list) => list.reduce((sum, r) => sum + Number(r.net), 0));
      const max = Math.max(...numbers.map(Math.abs), 1);
      return (
        <div className={css.chart} key={currency} aria-label={"Tổng quan lương " + currency}>
          {points.map((list, i) => (
            <button
              key={i}
              disabled={!list.length}
              title={totals(list)}
              aria-label={"Tháng " + (i + 1) + " · " + totals(list)}
              onClick={() => setMonth(key(y, i + 1))}
            >
              <i
                style={{
                  height: Math.max(list.length ? 1 : 0, (Math.abs(numbers[i]) * 86) / max) + "%",
                  backgroundColor: numbers[i] < 0 ? "var(--color-danger)" : undefined,
                }}
              />
              Th.{i + 1}
            </button>
          ))}
        </div>
      );
    });
  }
  function settled(list: Settlement[] | null, y: number) {
    const subset = list?.filter((x) => x.date.startsWith(String(y)));
    return (
      <strong className={css.amount}>
        {subset?.length ? subset.reduce((sum, x) => sum + x.amount, 0).toLocaleString("vi-VN") + " VND" : "--"}
      </strong>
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
          rows.length > 0 && (
            <YearPanel {...panel} label="Tổng quan lương">
              {chart}
            </YearPanel>
          )
        )}
        {children}
        {!error && (
          <YearPanel {...panel} label="Lương thực nhận">
            {(y) => (
              <div className="profile-allowance-month-grid">
                {months.map((m) => (
                  <button key={m} type="button" className={css.month} onClick={() => setMonth(key(y, m))}>
                    Tháng {m}
                    <strong>{totals(byDate(key(y, m)))}</strong>
                  </button>
                ))}
              </div>
            )}
          </YearPanel>
        )}
      </div>
      <aside className="employee-profile-column" aria-label="Tổng hợp và lịch sử lương">
        {!error && (
          <YearPanel {...panel} label="Tổng lương thực nhận">
            {(y) => <strong className={css.amount}>{totals(byDate(y))}</strong>}
          </YearPanel>
        )}
        {rewards && (
          <YearPanel {...panel} label="Tổng tiền thưởng đã nhận">
            {(y) => settled(rewards, y)}
          </YearPanel>
        )}
        {penalties && (
          <YearPanel {...panel} label="Tổng tiền đã bị phạt">
            {(y) => settled(penalties, y)}
          </YearPanel>
        )}
        {rows.length > 0 && (
          <section className="employee-profile-panel">
            <header className="employee-profile-panel-header">
              <h2>Lịch sử lương thực nhận</h2>
              <CollapseButton label="Lịch sử lương thực nhận" />
            </header>
            <div className={css.list}>
              {years
                .filter((y) => byDate(y).length)
                .map((y, i) => (
                  <details key={y} open={i === 0}>
                    <summary>
                      Năm {y}
                      <CaretDown size={16} />
                    </summary>
                    {months
                      .filter((m) => byDate(key(y, m)).length)
                      .reverse()
                      .map((m) => (
                        <button key={m} onClick={() => setMonth(key(y, m))}>
                          Tháng {m}
                          <strong>{totals(byDate(key(y, m)))}</strong>
                        </button>
                      ))}
                  </details>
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
