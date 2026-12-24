import { CollapseButton } from "./collapse-button";
import { profileData } from "./profile-data";
import styles from "./imported-history.module.css";

type Tab = "work" | "insurance" | "allowances";
const titles = {
  employment: "Quá trình làm việc",
  concurrent: "Kiêm nhiệm",
  insurance: "Mức đóng BHXH",
  allowances: "Lịch sử phụ cấp",
};
type Section = keyof typeof titles;
export type History = {
  section: Section;
  rows: {
    date: string;
    label: string;
    detail: string;
    value: string;
    title?: string;
    end?: string;
    rights?: string;
  }[];
};

export function readHistory(employeeId: string, tab: Tab) {
  return profileData<History[]>(`/employees/${encodeURIComponent(employeeId)}/imported-history?tab=${tab}`);
}
export async function ImportedHistory({ employeeId, tab }: { employeeId: string; tab: Tab }) {
  const { data, error, denied } = await readHistory(employeeId, tab);
  if (denied) return null;
  return data ? <HistoryPanels groups={data} /> : <p role="status">{error}</p>;
}
export function HistoryPanels({ groups }: { groups: History[] }) {
  return groups
    .filter((g) => g.rows.length)
    .map(({ section, rows }) => {
      const concurrent = section === "concurrent";
      const money = section === "insurance" || section === "allowances";
      return (
        <section key={section} className="employee-profile-panel" aria-label={titles[section]}>
          <header className="employee-profile-panel-header">
            <h2>{titles[section]}</h2>
            <CollapseButton label={titles[section]} />
          </header>
          <div className={styles.scroll} tabIndex={0} role="region" aria-label={titles[section]}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{concurrent ? "Ngày bắt đầu" : section === "insurance" ? "Từ tháng" : "Từ ngày"}</th>
                  {concurrent && <th>Ngày kết thúc</th>}
                  <th>
                    {concurrent
                      ? "Phòng ban kiêm nhiệm"
                      : section === "insurance"
                        ? "Lý do"
                        : section === "employment"
                          ? "Sự kiện"
                          : "Phụ cấp"}
                  </th>
                  {money && <th>{section === "insurance" ? "Mức đóng BH (đ)" : "Số tiền (đ)"}</th>}
                  {concurrent && (
                    <>
                      <th>Vị trí</th>
                      <th>Chức vụ</th>
                      <th>Quyền nhân sự (theo hồ sơ)</th>
                    </>
                  )}
                  {section === "allowances" && <th>Ghi chú</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, index) => (
                  <tr key={r.date + r.label + index}>
                    <td>{r.date.split("-").reverse().join("/")}</td>
                    {concurrent && <td>{r.end ? r.end.split("-").reverse().join("/") : "--"}</td>}
                    <td>{r.label}</td>
                    {money && <td>{r.value !== "" ? Number(r.value).toLocaleString("vi-VN") : "--"}</td>}
                    {concurrent && (
                      <>
                        <td>{r.value}</td>
                        <td>{r.title || "--"}</td>
                        <td>{r.rights || "--"}</td>
                      </>
                    )}
                    {section === "allowances" && <td>{r.detail || "--"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      );
    });
}
