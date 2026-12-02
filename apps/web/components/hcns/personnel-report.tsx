import type { CSSProperties } from "react";
import { Briefcase, FileClock, Users, UserStatus } from "@/lib/icons";
import { widgetLabels } from "@/lib/personnel-board-config";
import type { ChartGroup, PersonnelBoardData } from "@/lib/personnel-board-data";

const metricIcons = { active: Users, expiring: FileClock, newContracts: Briefcase, headcount: Users, resigned: UserStatus, newEmployees: Users };
const chartColors = ["var(--color-success)", "var(--color-primary)", "var(--color-warning)", "var(--color-module-purple)", "var(--color-module-red)"];

function PersonnelChart({ title, rows, pie }: { title: string; rows: ChartGroup[]; pie: boolean }) {
  const groups = pie && rows.length > 5
    ? [...rows.slice(0, 4), { label: "Nhóm còn lại", count: rows.slice(4).reduce((sum, row) => sum + row.count, 0) }]
    : rows.slice(0, 10);
  const total = groups.reduce((sum, row) => sum + row.count, 0);
  const colors = groups.map(({ count }, index) => {
    const countBefore = groups.slice(0, index).reduce((sum, group) => sum + group.count, 0);
    const start = countBefore / total * 100;
    const end = (countBefore + count) / total * 100;
    return `${chartColors[index % chartColors.length]} ${start}% ${end}%`;
  });

  return (
    <article className="user-panel personnel-chart">
      <h2>{title}</h2>
      {groups.length > 0 ? (
        <div className={pie ? "personnel-chart-pie-layout" : "personnel-chart-bars"}>
          {pie && <div className="personnel-chart-pie" aria-hidden="true" style={{ background: `conic-gradient(${colors.join(",")})` }} />}
          <ul>
            {groups.map(({ label, count }, index) => (
              <li key={label}>
                <span className="personnel-chart-key" aria-hidden="true" style={{ background: chartColors[index % chartColors.length] }} />
                <span>{label}</span>
                <strong>{count.toLocaleString("vi-VN")}</strong>
                {!pie && <span className="personnel-chart-bar" aria-hidden="true" style={{ "--bar-width": `${count / groups[0].count * 100}%` } as CSSProperties} />}
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="account-empty-state">Chưa có dữ liệu trong kỳ đã chọn.</p>}
    </article>
  );
}

export function PersonnelReport({ data, summary }: { data: PersonnelBoardData; summary: boolean }) {
  return (
    <main className={`personnel-report-board${summary ? " personnel-report-board--summary" : ""}`} aria-label="Nội dung báo cáo">
      {data.unavailable && <p className="account-empty-state" role="status">Một phần dữ liệu báo cáo chưa tải được.</p>}
      {data.widgets.map((key) => {
        if (key in data.metrics) {
          const metric = key as keyof typeof data.metrics;
          const Icon = metricIcons[metric];
          const value = data.metrics[metric];
          if (value === null) return null;
          const tone = metric === "expiring" ? "attention" : metric === "resigned" ? "critical" : "positive";
          return (
            <article className={`user-panel admin-home-metric admin-home-metric--${tone} personnel-report-metric`} key={key}>
              <span className="admin-home-metric-icon"><Icon size={32} aria-hidden="true" /></span>
              <span><span className="admin-home-metric-label">{widgetLabels[metric]}</span><strong>{value.toLocaleString("vi-VN")}</strong></span>
            </article>
          );
        }

        const chart = key as keyof typeof data.charts;
        const rows = data.charts[chart];
        return rows && <PersonnelChart key={key} title={widgetLabels[chart]} rows={rows} pie={chart === "gender" || chart === "contractTypes"} />;
      })}
    </main>
  );
}
