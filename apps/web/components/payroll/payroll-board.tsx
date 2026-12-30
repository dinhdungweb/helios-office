import type { CSSProperties } from "react";
import { CheckCircle, CurrencyDollar, Flag, History } from "@/lib/icons";
import { axisLabel, boardAmount, chartTicks, type PayrollBoard as Board, type PayrollBoardPoint } from "@/lib/payroll-board";
import styles from "./payroll-board.module.css";

const colors = ["#16c971", "#ff5c5c", "#859dc8", "#dba4ff", "#1eaefc", "#8f7bff", "#fdc400", "#8a7ff0", "#f4778f", "#fdae7b",
  "#6fae95", "#b896d6", "#f3bdd8", "#56dccb", "#f5da84", "#b36f4f", "#5b93ab", "#6d6bf5", "#87dcd0", "#3b7560"];
const color = (index: number) => colors[index % colors.length];

function Metric({ label, value, tone, icon: Icon }: { label: string; value: number; tone: string; icon: typeof Flag }) {
  return <article className={styles.metric} style={{ "--tone": tone } as CSSProperties}>
    <Icon size={40} aria-hidden="true" />
    <div><h2>{label}</h2><strong>{boardAmount(value)} ₫</strong></div>
  </article>;
}

function Chart({ title, points, group, horizontal = false }: { title: string; points: PayrollBoardPoint[]; group: string; horizontal?: boolean }) {
  const ticks = chartTicks(Math.max(0, ...points.map(({ value }) => value)));
  const top = ticks.at(-1) || 1;
  return <article className={styles.card}>
    <h2>{title}</h2>
    {points.length ? <div className={styles.chartScroll}><div className={horizontal ? styles.rows : styles.columns}>
      <div className={styles.axis} aria-hidden="true">{ticks.map((tick) => <span key={tick} style={{ "--at": `${tick / top * 100}%` } as CSSProperties}><i>{axisLabel(tick)}</i></span>)}</div>
      <ul aria-label={title}>{points.map(({ label, value }, index) => <li key={label}>
        <span className={styles.label} title={horizontal ? label : undefined}>{label}</span>
        <span className={styles.track} tabIndex={0}>
          <span className={styles.bar} style={{ "--size": `${value / top * 100}%`, background: color(index) } as CSSProperties} />
          <span className={styles.tip} style={{ borderColor: color(index) }}>{group} : <b>{label}</b><br />Tổng : <b>{boardAmount(value)}</b></span>
        </span>
      </li>)}</ul>
    </div></div> : <p className={styles.empty}>Chưa có dữ liệu</p>}
  </article>;
}

function Pie({ title, points }: { title: string; points: PayrollBoardPoint[] }) {
  const sum = points.reduce((result, { value }) => result + value, 0);
  const slices = points.map((point, index) => ({
    ...point, share: point.value / sum, start: points.slice(0, index).reduce((result, { value }) => result + value, 0) / sum
  }));
  return <article className={styles.card}>
    <h2>{title}</h2>
    {slices.length ? <div className={styles.pie}>
      <div aria-hidden="true" style={{ background: `conic-gradient(${slices.map(({ start, share }, index) => `${color(index)} ${start * 100}% ${(start + share) * 100}%`).join(",")})` }} />
      <ul aria-label={title}>{slices.map(({ label, value, share }, index) => <li key={label} title={`${label}: ${boardAmount(value)}`}
        style={{ "--color": color(index) } as CSSProperties}>{label} <span>{(share * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</span></li>)}</ul>
    </div> : <p className={styles.empty}>Chưa có dữ liệu</p>}
  </article>;
}

export function PayrollBoard({ board }: { board: Board }) {
  return <>
    {board.otherCurrencies && <p className={styles.note} role="status">Dashboard chỉ cộng số tiền VND, chưa gồm bảng lương có loại tiền khác.</p>}
    <div className={styles.board}>
      <div>
        <Metric label="Tổng tiền lương đã chi lưu trên hệ thống" value={board.all} tone="#1eaefc" icon={Flag} />
        <Metric label="Tổng quỹ lương đã chi năm hiện tại" value={board.year} tone="#ff9000" icon={CurrencyDollar} />
        <Metric label="Dự kiến quỹ lương tháng hiện tại" value={board.expected} tone="#1eaefc" icon={CheckCircle} />
        <Metric label="Tổng chi lương tháng trước" value={board.previousMonth} tone="#2f8f3a" icon={History} />
        <Pie title="Biểu đồ lương theo hình thức chi lương" points={board.byMethod} />
      </div>
      <div>
        <Chart title="Biểu đồ thống kê tổng tiền lương theo tên bảng lương" points={board.byName} group="Tên bảng lương" horizontal />
        <Chart title={`Bảng lương nhân sự tháng ${board.month}`} points={board.byPeopleThisMonth} group="Nhân sự" />
        <Chart title="Thống kê tổng chi lương trên số lượng nhân sự" points={board.byPeople} group="Nhân sự" />
      </div>
    </div>
  </>;
}
