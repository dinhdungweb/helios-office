"use client";
import { useState } from "react";
import { CalendarCheck, Clock } from "@/lib/icons";
import type { PersonalTemplateReport } from "@/lib/personal-attendance-templates";
const number = (value: number | null) => (value === null ? "—" : String(Number(value.toFixed(4))));
const money = (value: number) => (value < 0 ? "-" : "") + "₫" + Math.abs(value).toLocaleString("en-US", { maximumFractionDigits: 2 });
type Stat = { id: string; label: string; value: number | string | null; unit?: "₫" | null };
export function PersonalTemplateStats({ data, month, remainingUnits = null }: { data: PersonalTemplateReport; month: string; remainingUnits?: number | null }) {
  const [tab, setTab] = useState("active");
  const [year, m] = month.split("-");
  const sum = (key: string) =>
    data.rows.some((row) => row.aggregates[key] == null)
      ? null
      : data.rows.reduce((total, row) => total + (row.aggregates[key] ?? 0), 0);
  const standard = (key: string) => {
    const values = [...new Set(data.rows.map((row) => row.aggregates[key]))];
    return values.length === 1 ? (values[0] ?? null) : null;
  };
  const units = data.rows.some((row) => row.totalUnits === null)
    ? null
    : data.rows.reduce((total, row) => total + (row.totalUnits ?? 0), 0);
  const own: Stat[] = data.columns.map((column) => {
    const values = data.rows.map(
      (row) =>
        row.formulaTotals?.[column.scope + "!" + column.key] ??
        (column.scope === "MONTH" ? row.formulaValues[column.key] : null) ??
        null
    );
    const value =
      column.result === "number"
        ? values.some((value) => value === null || typeof value !== "number")
          ? null
          : values.reduce<number>((sum, value) => sum + Number(value), 0)
        : values.filter((value) => value !== null && value !== "").join(" | ");
    return { id: column.scope + "!" + column.key, label: column.label, value };
  });
  // The fixed 1Office list comes first, then the board's own columns. 1Office always leaves the two
  // "tăng ca" figures empty and puts them just before "Số công nghỉ phép".
  const fixed: Stat[] = data.statistics.flatMap(({ key, ...row }) => [
    ...(key === "LEAVE_P" ? [
      { id: "OVERTIME_UNITS", label: "Số công tăng ca", value: "" },
      { id: "OVERTIME_HOURS", label: "Số giờ tăng ca", value: "" }
    ] : []),
    { id: key, ...row }
  ]);
  const advance: Stat[] = remainingUnits !== null && units !== null
    ? [{ id: "ADVANCE", label: "Công tạm tính đến cuối tháng", value: units + remainingUnits }]
    : [];
  const stats = [...advance, ...fixed, ...own];
  const shown = ({ value, unit }: Stat) =>
    typeof value === "number" ? (unit === "₫" ? money(value) : number(value)) : (value ?? "—");
  const generated = (value: number | string | null) => value !== null && value !== 0 && value !== "";
  const visible = stats.filter((row) => (tab === "active" ? generated(row.value) : !generated(row.value)));
  const issues = [...new Set(data.rows.flatMap((row) => row.formulaIssues))];
  return (
    <aside className="attendance-stats-panel" aria-labelledby="attendance-template-stats-title">
      <header className="attendance-stats-header">
        <h2 id="attendance-template-stats-title">
          Thống kê T{m}, {year}
        </h2>
      </header>
      <div className="attendance-summary-grid">
        <article className="attendance-summary-card">
          <span>
            <CalendarCheck size={18} aria-hidden />
          </span>
          <div>
            <p>Công thực tế</p>
            <strong>
              {number(units)}
              <span title={"Công chuẩn theo mẫu " + data.name}>/{number(standard("standardUnits"))}</span>
            </strong>
          </div>
        </article>
        <article className="attendance-summary-card">
          <span>
            <Clock size={18} aria-hidden />
          </span>
          <div>
            <p>Giờ làm thực tế</p>
            <strong>
              {number(sum("workedHours"))}
              <span title={"Giờ chuẩn theo mẫu " + data.name}>/{number(standard("standardHours"))}</span>
            </strong>
          </div>
        </article>
      </div>
      <div className="attendance-stat-tabs" role="tablist" aria-label="Loại dữ liệu công">
        {[
          ["active", "Dữ liệu phát sinh"],
          ["inactive", "Dữ liệu không phát sinh"]
        ].map(([key, label]) => (
          <button
            type="button"
            role="tab"
            key={key}
            className={tab === key ? "is-active" : undefined}
            aria-selected={tab === key}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <dl className="attendance-stat-list">
        {visible.map((row) => (
          <div key={row.id}>
            <dt>{row.label}</dt>
            <dd>{shown(row)}</dd>
          </div>
        ))}
      </dl>
      {data.lockedAt && <p className="attendance-detail-holiday">Bảng công đã chốt.</p>}
      {issues.length > 0 && (
        <div role="alert" className="account-api-banner">
          <strong>Kết quả còn lỗi công thức</strong>
          {issues.map((issue) => (
            <span key={issue}>{issue}</span>
          ))}
        </div>
      )}
    </aside>
  );
}
