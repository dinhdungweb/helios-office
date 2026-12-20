import type { ReactNode } from "react";
import { PersonnelSettingsWorkspaceShell } from "./personnel-settings-workspace-shell";
import { GradeToolbar } from "./salary-grade-toolbar";
import { StateBlock } from "@/components/ui/primitives";
import type { GradeImportDetail, GradeImportSummary } from "@/lib/personnel-grades";
import { gradeFields } from "@/lib/salary-grade-mapping";
import catalog from "./minimum-wage-regions.module.css";
import css from "./salary-grade-io.module.css";

const date = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });
function when(value: string, seconds = false) {
  const instant = new Date(value);
  const time = instant.toLocaleTimeString("en-GB", {timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit",
    second: seconds ? "2-digit" : undefined});
  return time + " " + date.format(instant);
}

export function GradeIO({title, children, detail, error}: {
  title: string; children: ReactNode; detail?: boolean; error?: string;
}) {
  return <PersonnelSettingsWorkspaceShell activeItem="salary-grades" searchAction="/admin/settings/salary-grades">
    <section className={catalog.panel + " " + css.panel} aria-label={title}>
      <GradeToolbar title={title}/>
      <div className={detail ? css.detail : css.content}>
        {error ? <StateBlock tone="error" title="Không tải được dữ liệu">{error}</StateBlock> : children}
      </div>
    </section>
  </PersonnelSettingsWorkspaceShell>;
}

export function GradeHistory({items}: {items: GradeImportSummary[]}) {
  if (!items.length) return <StateBlock tone="empty" title="Không tìm thấy kết quả nào"/>;
  return <div className={catalog.tableWrap} tabIndex={0} aria-label="Lịch sử import">
    <table className={css.history}>
      <thead><tr>{["Bắt đầu", "Cập nhật", "Thành công", "Trạng thái", "Tiến độ", "Thực hiện"].map(label =>
        <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{items.map(item => {
        const href = "/admin/settings/salary-grades/importdetail?ID=" + encodeURIComponent(item.id);
        return <tr key={item.id} title={item.fileName}>
          <td><a href={href}>{when(item.createdAt)}</a></td>
          <td><a href={href} tabIndex={-1}>{when(item.finishedAt)}</a></td>
          <td><a href={href} tabIndex={-1}>{item.imported}/{item.total}</a></td>
          <td><a href={href} tabIndex={-1}>Kết thúc</a></td>
          <td><a href={href} tabIndex={-1}>100%</a></td>
          <td><a href={href} tabIndex={-1}><span className={catalog.creator} title={item.createdBy} aria-label={item.createdBy}>{item.createdBy.slice(0,1).toUpperCase()}</span></a></td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

export function GradeDetail({record}: {record: GradeImportDetail}) {
  const minutes = Math.floor((Date.parse(record.finishedAt) - Date.parse(record.createdAt)) / 60000);
  const widths = [54,73,139,170,179,158,162,219,136,52,139,88,91,121,104,62];
  return <>
    <div className={css.count}>Hiển thị {record.total ? 1 : 0} - {record.total} / {record.total} bản ghi</div>
    <div className={css.scroll} role="region" aria-label="Kết quả import từng dòng" tabIndex={0}>
      <table className={css.results}>
        <colgroup>{widths.map((width,i) => <col key={i} style={{width}}/>)}</colgroup>
        <thead><tr><th>STT</th><th>Kết quả</th>{gradeFields.map(([id,label]) => <th key={id}>{label}</th>)}</tr></thead>
        <tbody>{record.rows.map((row, index) => <tr key={row.row}>
          <td title={"Hàng Excel " + row.row}>{index + 1}</td>
          <td>{row.status === "success" ? <span className={css.success}>TẠO MỚI</span> :
            <details className={css.issue}><summary>LỖI ({row.messages.length})</summary>
              <div role="tooltip">{row.messages.map((message,i) => <div key={i}>{message}</div>)}</div>
            </details>}</td>
          {gradeFields.map(([id], i) => <td key={id} title={row.values[i]}>{row.values[i] || "--"}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <div className={css.stats}>
      <div>Người thực hiện</div>
      <div>{record.createdBy}</div>
      <span>Bắt đầu {when(record.createdAt, true)}</span>
      <span>Kết thúc {when(record.finishedAt, true)}</span>
      <span>Thời gian {minutes} phút</span>
      <span>Import thành công {record.imported}/{record.total} bản ghi</span>
    </div>
  </>;
}
