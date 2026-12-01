import { ResponsiveTable } from "@/components/ui/primitives";
import type { HcnsDashboardData } from "@/lib/hcns-dashboard-api";

export function PersonnelReport({ data, detailed }: { data: HcnsDashboardData; detailed: boolean }) {
  const widgets = new Set(data.visibleWidgets);
  const report = [
    { label: "Nhân sự đang làm việc", enabled: widgets.has("organization"), source: "/employees", value: data.organization.activeEmployees },
    { label: "Nhân sự mới tháng này", enabled: widgets.has("people"), source: "/employees", value: data.movement.newHiresThisMonth },
    { label: "Hợp đồng sắp hết hạn", enabled: widgets.has("contracts"), source: "/contracts", value: data.contracts.expiringCount },
    { id: "requests", label: "Đơn từ chờ xử lý", enabled: widgets.has("requests"), source: "/leave-requests", value: data.requests.pendingCount },
    { id: "attendance", label: "Bản ghi công cần kiểm tra", enabled: widgets.has("attendance"), source: "/attendance/summary", value: data.attendance.needReview }
  ].filter(({ enabled }) => enabled);
  const errors = new Set(data.errors.map((message) => message.split(" ")[0]));

  return (
    <main className="personnel-report-board">
      <section className="user-panel" aria-label="Chỉ số nhân sự">
        <ResponsiveTable label="Chỉ số nhân sự">
          <table>
            <thead><tr><th scope="col">Chỉ số</th><th scope="col">Số lượng</th></tr></thead>
            <tbody>
              {report.map(({ id, label, source, value }) => (
                <tr id={id} key={label}><th scope="row">{label}</th><td>{errors.has(source) ? "—" : value.toLocaleString("vi-VN")}</td></tr>
              ))}
              {!report.length && <tr><td colSpan={2}><span className="account-empty-state">Chưa có báo cáo được chia sẻ với tài khoản này.</span></td></tr>}
            </tbody>
          </table>
        </ResponsiveTable>
      </section>
      {detailed && widgets.has("organization") && (
        <section className="user-panel" id="analytics" aria-labelledby="personnel-report-departments">
          <header className="user-panel-header"><h2 id="personnel-report-departments">Nhân sự theo phòng ban</h2></header>
          <ResponsiveTable label="Nhân sự theo phòng ban">
            <table>
              <thead><tr><th scope="col">Phòng ban</th><th scope="col">Nhân sự</th></tr></thead>
              <tbody>
                {data.organization.departments.map(({ id, name, headcount }) => (
                  <tr key={id}><th scope="row">{name}</th><td>{headcount.toLocaleString("vi-VN")}</td></tr>
                ))}
                {!data.organization.departments.length && <tr><td colSpan={2}><span className="account-empty-state">Chưa có dữ liệu phòng ban.</span></td></tr>}
              </tbody>
            </table>
          </ResponsiveTable>
        </section>
      )}
    </main>
  );
}
