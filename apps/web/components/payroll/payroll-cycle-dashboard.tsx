import { ChartLineUp, CurrencyDollar, Users, Wallet } from "@/lib/icons";
import { formatPayrollAmount, type PayrollCycleItems, type PayrollCycleSummary } from "@/lib/payroll-cycle";
import styles from "./payroll-detail.module.css";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const axisNumber = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, signDisplay: "exceptZero" });
const dashboardAmount = (value: string) => formatPayrollAmount(value).replace(/[.,]/g, separator => separator === "." ? "," : ".");
const monthLabel = (month: string) => `${month.slice(5, 7)}/${month.slice(0, 4)}`;

type Point = { label: string; value: number; display: string; currency?: string };

function Plot({ title, points }: { title: string; points: Point[] }) {
  const upper = Math.max(0, ...points.map(({ value }) => value));
  const lower = Math.min(0, ...points.map(({ value }) => value));
  const range = upper - lower || 1;
  const zero = upper / range * 100;
  const ticks = upper === 0 && lower === 0 ? [0] : Array.from({ length: 5 }, (_, i) => upper - (range * i) / 4);
  return <div className={styles.chartScroll}>
      <div className={styles.chartAxis} aria-hidden="true">
        {ticks.map((tick, i) => <span key={i} style={{ top: `${i * 25}%` }}>{axisNumber.format(tick)}</span>)}
      </div>
      <ul className={styles.chartPlot} aria-label={title}>
        {points.map(({ label, value, display }, index) => {
          const bar = Math.abs(value) / range * 100;
          return <li key={index} title={`${label} · ${display}`}>
            <div className={styles.chartColumn} aria-hidden="true">
              <span className={styles.chartBaseline} style={{ top: `${zero}%` }} />
              <span className={styles.chartBar} style={{ top: `${value >= 0 ? zero - bar : zero}%`, height: `${bar}%` }} />
            </div>
            <span className={styles.chartLabel}>{label}</span>
            <span className="sr-only"> {display}</span>
          </li>;
        })}
      </ul>
    </div>;
}

function Chart({ title, points }: { title: string; points: Point[] }) {
  const currencies = new Set(points.map(({ currency }) => currency));
  return <details open className={`${styles.panel} ${styles.dashboardChart}`}>
    <summary><h2>{title}</h2></summary>
    {points.length ? [...currencies].map((currency) => <div key={currency ?? "all"}>
      {currencies.size > 1 && <p className={styles.chartCurrency}>{currency}</p>}
      <Plot title={title} points={points.filter((point) => point.currency === currency)} />
    </div>) : <p className={styles.chartEmpty}>Chưa có dữ liệu</p>}
  </details>;
}

function relatedCycles(cycle: PayrollCycleSummary, all: PayrollCycleSummary[]) {
  const currentMonth = cycle.periodStart.slice(0, 7);
  const candidates = new Map<string, PayrollCycleSummary[]>();
  for (const item of all) {
    const month = item.periodStart.slice(0, 7);
    const sameSeries = cycle.templateId ? item.templateId === cycle.templateId
      : Boolean(cycle.importedKeyword && item.importedKeyword === cycle.importedKeyword && item.importedKind === cycle.importedKind);
    if (!sameSeries || month > currentMonth || !item.totals?.length) continue;
    const existing = candidates.get(month) ?? [];
    existing.push(item);
    candidates.set(month, existing);
  }
  candidates.set(currentMonth, [cycle]);
  return [...candidates].filter(([, items]) => items.length === 1)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, [item]]) => ({
      month, totals: item.totals ?? [], count: item.employeeCount ?? 0, calculated: item._count?.items ?? 0
    }));
}

export function PayrollCycleDashboard({ cycle, data, history }: {
  cycle: PayrollCycleSummary; data: PayrollCycleItems; history: PayrollCycleSummary[];
}) {
  const month = cycle.periodStart.slice(0, 7);
  const monthStart = new Date(`${month}-01T00:00:00.000Z`);
  monthStart.setUTCMonth(monthStart.getUTCMonth() - 1);
  const previousMonth = monthStart.toISOString().slice(0, 7);
  const related = relatedCycles(cycle, history);
  const previous = related.find((item) => item.month === previousMonth);
  const currencies = new Set(data.summaries.currency.map((row) => row.currency));
  const showCurrency = (name: string, currency: string) => currencies.size > 1 ? `${name} (${currency})` : name;
  const groups = [
    { name: "Lương theo phòng ban", rows: data.departments.map((row) => ({ ...row, label: row.department })) },
    { name: "Lương theo vị trí", rows: data.summaries.position },
    { name: "Lương theo chức vụ", rows: data.summaries.jobTitle }
  ];
  const count = (cycle.employeeCount ?? data.items.length);
  const points = related.flatMap(({ month: period, totals, calculated }) => totals.map(({ amount, currency }) => ({
    month: period, count: period === month ? data.summaries.currency.find((row) => row.currency === currency)?.count ?? 0
      : totals.length === 1 ? calculated : 0,
    label: monthLabel(period), value: Number(amount), display: dashboardAmount(amount), currency
  })));
  const currentCount = related.filter((item) => item.totals.length).map((item) => ({
    label: monthLabel(item.month), value: item.count, display: number.format(item.count)
  }));
  const trends = points.map((point) => {
    const priorMonth = `${Number(point.month.slice(0, 4)) - 1}${point.month.slice(4)}`;
    const prior = points.find((item) => item.month === priorMonth && item.currency === point.currency);
    if (!prior?.value) return null;
    const value = (point.value - prior.value) / Math.abs(prior.value) * 100;
    return { ...point, value, display: `${percent.format(value)}%` };
  }).filter((point): point is Point & typeof points[number] => point !== null);

  return <div className={styles.stack}>
    <details open className={styles.panel}>
      <summary><h2>Tổng quan lương</h2></summary>
      <div className={styles.dashboardOverview}>
        <div className={styles.dashboardMetrics}>
          <div><Wallet size={23} aria-hidden="true" /><div>
            {data.summaries.currency.map(({ currency, net }) => {
              const prior = previous?.totals.find((item) => item.currency === currency);
              const delta = prior && Number(prior.amount) ? (Number(net) - Number(prior.amount)) / Math.abs(Number(prior.amount)) * 100 : null;
              return <strong key={currency}>{dashboardAmount(net)} {currency !== "VND" && <small>{currency}</small>}
                {delta !== null && <small>{percent.format(delta)}%</small>}</strong>;
            })}
            {!currencies.size && <strong>—</strong>}<span>Tổng lương kỳ này</span>
          </div></div>
          <div><Users size={23} aria-hidden="true" /><div><strong>{number.format(count)}</strong><span>Số nhân sự</span></div></div>
          <div><CurrencyDollar size={23} aria-hidden="true" /><div>
            {data.summaries.currency.map(({ currency, count, net }) => <strong key={currency}>{number.format(Number(net) / count)} {currency !== "VND" && <small>{currency}</small>}</strong>)}
            {!currencies.size && <strong>—</strong>}<span>Lương / nhân sự</span>
          </div></div>
          <div><ChartLineUp size={23} aria-hidden="true" /><div>
            {data.summaries.currency.map(({ currency, net }) => <strong key={currency}>{number.format(Number(net) * 12)} {currency !== "VND" && <small>{currency}</small>}</strong>)}
            {!currencies.size && <strong>—</strong>}<span>Lương năm (run-rate)</span>
          </div></div>
        </div>
        {previous && <p>So với kỳ {monthLabel(previousMonth)}</p>}
      </div>
    </details>
    <div className={styles.dashboardCharts}>
      <details open className={`${styles.panel} ${styles.dashboardChart}`}><summary><h2>Cơ cấu lương</h2></summary><p className={styles.chartEmpty}>Chưa có dữ liệu</p></details>
      {groups.map((group) => <Chart key={group.name} title={group.name} points={group.rows.map((row) => ({
        label: showCurrency(row.label, row.currency), value: Number(row.net), display: dashboardAmount(row.net), currency: row.currency
      }))} />)}
      <Chart title="Biến động tổng lương theo kỳ" points={points} />
      <Chart title="Biến động nhân sự theo kỳ" points={currentCount} />
      <Chart title="Biến động lương trung bình theo kỳ" points={points.filter((point) => point.count > 0).map((point) => ({
        ...point, value: point.value / point.count, display: number.format(point.value / point.count)
      }))} />
      <Chart title="Tăng trưởng lương so cùng kỳ năm trước" points={trends} />
    </div>
  </div>;
}
