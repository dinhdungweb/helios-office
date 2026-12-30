import css from "./personal-profile.module.css";

type Balance = {
  year: number;
  month?: number;
  total: number;
  actual: number;
  opening?: number;
  used: number;
  added: number;
  expired: number;
  advance: number;
  closed?: boolean;
};
export type MyCompensation = {
  annual: Balance[];
  months: Balance[];
  history: {
    date: string;
    minutes: number;
    field: string;
    reasonCode?: string;
    note?: string;
    expires?: string;
    imported?: boolean;
  }[];
};
const labels: Record<string, string> = {
  manual: "Thủ công",
  compensatory: "Nghỉ bù",
  attendance: "Chấm công",
  absence: "Vắng mặt",
  overtime: "Làm thêm",
  shift_extension: "Tăng ca",
  other: "Khác",
};
const fmt = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
const date = (s: string) => s.slice(0, 10).split("-").reverse().join("/");

export function CompensatoryTables({
  rows,
  monthly,
  history,
}: {
  rows?: Balance[];
  monthly?: boolean;
  history?: MyCompensation["history"];
}) {
  if (!history?.length && !rows?.length) return <p className={css.empty}>Không tìm thấy kết quả nào</p>;
  if (history)
    return (
      <ol className={css.timeline}>
        {history.map((h, i) => {
          const hours = (h.field === "used" ? -Math.abs(h.minutes) : h.minutes) / 60;
          return (
            <li key={h.date + "-" + i} data-debit={hours < 0}>
              <time>{date(h.date)}</time>
              <div>
                <strong>
                  {h.imported
                    ? "Import"
                    : (labels[h.reasonCode ?? ""] ?? (hours < 0 ? "Sử dụng" : "Cộng nghỉ bù"))}
                </strong>
                <b>
                  {hours > 0 ? "+" : ""}
                  {fmt(hours)} giờ
                </b>
                {h.expires && <small>Hạn: {date(h.expires)}</small>}
                {h.note && <small>Ghi chú: {h.note}</small>}
              </div>
            </li>
          );
        })}
      </ol>
    );
  return (
    <div className={css.scroll} tabIndex={0} role="region" aria-label="Số giờ nghỉ bù">
      <table className={css.table}>
        <thead>
          <tr>
            <th>{monthly ? "Tháng" : "Năm"}</th>
            <th>Tổng tồn</th>
            <th>{monthly ? "Tồn đầu tháng" : "Tồn thực tế"}</th>
            <th>Sử dụng</th>
            <th>Số giờ thêm</th>
            <th>Hết hạn</th>
            {monthly && <th>Tồn thực tế</th>}
            <th>Ứng</th>
            {monthly && <th>Chốt</th>}
          </tr>
        </thead>
        <tbody>
          {rows?.map((r) => (
            <tr key={r.year + "-" + r.month}>
              <td>
                {monthly && r.month + "/"}
                {r.year}
              </td>
              <td>{fmt(r.total)}</td>
              <td>{fmt(monthly ? (r.opening ?? 0) : r.actual)}</td>
              <td>{fmt(r.used)}</td>
              <td>{fmt(r.added)}</td>
              <td>{fmt(r.expired)}</td>
              {monthly && <td>{fmt(r.actual)}</td>}
              <td>{fmt(r.advance)}</td>
              {monthly && (
                <td>
                  <span className={css.pill} data-active={r.closed}>
                    {r.closed ? "Đã chốt" : "Chưa chốt"}
                  </span>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
