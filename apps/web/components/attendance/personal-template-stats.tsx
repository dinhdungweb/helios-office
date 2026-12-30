"use client";
import { useState } from "react";
import { CalendarCheck, Clock } from "@/lib/icons";
import type { PersonalTemplateReport } from "@/lib/personal-attendance-templates";
const number = (value: number | null) => (value === null ? "—" : String(Number(value.toFixed(4))));
export function PersonalTemplateStats({ data, month }: { data: PersonalTemplateReport; month: string }) {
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
  const stats = data.columns.map((column) => {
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
    return { ...column, value };
  });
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
          <div key={row.scope + row.key}>
            <dt>{row.label}</dt>
            <dd>{typeof row.value === "number" ? number(row.value) : (row.value ?? "—")}</dd>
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
