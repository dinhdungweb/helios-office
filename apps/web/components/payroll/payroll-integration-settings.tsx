"use client";

import { useRef, useState, useTransition } from "react";
import { Button, FormField, FormInput, ModalDialog, ToolbarActions } from "@/components/ui/primitives";
import type { PayrollIntegrationStatus } from "@/lib/payroll-settings";
import { revokePayrollIntegrationKey, rotatePayrollIntegrationKey } from "@/lib/payroll-template-actions";
import styles from "./payroll-settings-catalog.module.css";

const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export function PayrollIntegrationSettings({ data }: { data: PayrollIntegrationStatus }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [action, setAction] = useState<"rotate" | "revoke">("rotate");
  const [pending, run] = useTransition();

  function confirm(change: "rotate" | "revoke") {
    setAction(change);
    setError("");
    dialog.current?.showModal();
  }

  return <section className={styles.settings} aria-label="Cài đặt API bảng lương">
    <header className={styles.catalogHeader}><h2>Cài đặt API bảng lương</h2></header>
    <div className={styles.catalogForm}>
      <FormField label="Mã bảo mật API bảng lương" helpText={token ? "Mã mới chỉ hiển thị ở lần tạo này." : data.createdAt ? `Đang hoạt động · Tạo lúc ${date.format(new Date(data.createdAt))}` : "Chưa tạo mã bảo mật."}>
        <FormInput readOnly value={token || (data.active ? "••••••••••••••••" : "")} autoComplete="off" />
      </FormField>
      <ToolbarActions>{data.active && <Button onClick={() => confirm("revoke")}>Thu hồi mã</Button>}
        <Button variant="primary" onClick={() => confirm("rotate")}>{data.active ? "Đổi mã bảo mật" : "Tạo mã bảo mật"}</Button></ToolbarActions>
      <p>Gửi mã qua header <code>X-Payroll-Api-Key</code>.</p>
      <table className={styles.catalogTable}>
        <thead><tr><th>Phương thức và đường dẫn</th><th>Tham số</th><th>Thao tác</th></tr></thead>
        <tbody>
          <tr><th scope="row"><code>GET | POST /api/v1/payroll-api/payrolls</code></th><td>month, year</td><td>Danh sách kỳ theo tháng hoặc năm</td></tr>
          <tr><th scope="row"><code>GET | POST /api/v1/payroll-api/list</code></th><td>id hoặc alias, month, year. Có thể thêm columns.</td><td>Chi tiết kỳ đã duyệt hoặc đã công bố</td></tr>
          <tr><th scope="row"><code>POST /api/v1/payroll-api</code></th><td>alias, month, year, data</td><td>Nhập dữ liệu vào kỳ nháp theo PERSONNEL_CODE và từ khóa cột</td></tr>
        </tbody>
      </table>
      <pre>{JSON.stringify({ alias: "BANGLUONG", month: 12, year: 2026, data: [{ PERSONNEL_CODE: "NS001", THUONG_KPI: "100000" }] }, null, 2)}</pre>
    </div>
    <ModalDialog ref={dialog} title={action === "revoke" ? "Thu hồi mã bảo mật" : "Tạo mã bảo mật API"}
      onCloseRequest={() => { if (!pending) dialog.current?.close(); }} onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <div className="account-dialog-form">
        <p>{data.active ? "Các kết nối đang dùng mã cũ sẽ mất quyền truy cập." : "Mã này cấp quyền tích hợp đọc bảng lương đã duyệt và cập nhật trường của kỳ nháp."}</p>
        {error && <p role="alert">{error}</p>}
        <ToolbarActions><Button disabled={pending} onClick={() => dialog.current?.close()}>Hủy bỏ</Button>
          <Button variant="primary" isLoading={pending} onClick={() => run(async () => {
            const result = action === "rotate" ? await rotatePayrollIntegrationKey() : await revokePayrollIntegrationKey();
            if (!result.ok) { setError(result.error); return; }
            setToken("token" in result.data && typeof result.data.token === "string" ? result.data.token : "");
            dialog.current?.close();
          })}>{action === "revoke" ? "Thu hồi" : "Cập nhật"}</Button></ToolbarActions>
      </div>
    </ModalDialog>
  </section>;
}
