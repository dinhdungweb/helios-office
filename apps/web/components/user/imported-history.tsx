import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import styles from "./imported-history.module.css";

type Tab = "work" | "insurance" | "allowances";
const titles = {
  employment: "Quá trình làm việc",
  concurrent: "Kiêm nhiệm",
  insurance: "Lịch sử đóng bảo hiểm",
  allowances: "Lịch sử phụ cấp",
};
type Section = keyof typeof titles;
type History = {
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

export async function ImportedHistory({ employeeId, tab }: { employeeId: string; tab: Tab }) {
  let groups: History[];
  try {
    const token = await getSessionAccessToken();
    if (!token) return null;
    const response = await fetch(
      `${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/imported-history?tab=${tab}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      },
    );
    if (response.status === 403 || response.status === 404) return null;
    if (!response.ok) throw new Error();
    groups = await response.json();
  } catch {
    return <p role="status">Chưa tải được lịch sử từ file hồ sơ.</p>;
  }
  return groups.map(({ section, rows }) => {
    const concurrent = section === "concurrent";
    const money = section === "insurance" || section === "allowances";
    return (
      <section key={section} className="employee-profile-panel" aria-label={titles[section]}>
        <details open>
          <summary className={styles.title}>
            {titles[section]} ({rows.length})
          </summary>
          <p className={styles.note}>
            {section === "concurrent"
              ? "Quyền trong file chỉ để đối chiếu. HOFF không tự cấp quyền."
              : money
                ? "Lịch sử từ file hồ sơ. Các mốc này không thay đổi bảng lương."
                : "Các mốc từ file hồ sơ giữ nguyên trạng thái làm việc hiện tại."}
          </p>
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
                      <th>Quyền nhân sự</th>
                    </>
                  )}
                  {section === "allowances" && <th>Ghi chú</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.date + r.label}>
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
        </details>
      </section>
    );
  });
}
