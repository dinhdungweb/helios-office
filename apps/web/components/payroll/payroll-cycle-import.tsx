"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import { Button, FormField, FormInput, ToolbarActions } from "@/components/ui/primitives";
import { UploadSimple } from "@/lib/icons";
import { formatPayrollAmount, payrollCycleDetailUrl, payrollCyclePath } from "@/lib/payroll-cycle";
import { getTwoFactorStatus, type TwoFactorStatus } from "@/lib/two-factor-actions";
import { payrollImportPath, payrollImportHistoryPath } from "@/lib/payroll-cycle";
import styles from "./payroll-import.module.css";
import listStyles from "./payroll-list.module.css";

type Preview = {
  checksum: string;
  employees: number;
  errorCount: number;
  issues: { row: number; message: string }[];
  preview: { row: number; code: string; name: string; net: string }[];
  total: string;
};

const columns = [
  { name: "codeColumn", label: "Mã nhân sự", initial: "A", required: true },
  { name: "nameColumn", label: "Họ và tên", initial: "B", required: true },
  { name: "amountColumn", label: "Thực lĩnh", initial: "C", required: true },
  { name: "grossColumn", label: "Tổng thu nhập", initial: "", required: false }
];

export function PayrollCycleImportAction() {
  return <details className={`${listStyles.menu} ${listStyles.settingsMenu}`}>
    <summary><UploadSimple size={16} aria-hidden="true" /> Import</summary>
    <div className={listStyles.options}>
      <Link href={payrollImportPath}>Import trực tiếp bảng lương</Link>
      <Link href={payrollImportHistoryPath}>Lịch sử import bảng lương</Link>
    </div>
  </details>;
}

export function PayrollCycleImport({ currentMonth }: { currentMonth: string }) {
  const router = useRouter();
  const [month, setMonth] = useState(currentMonth);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const [busy, setBusy] = useState(false);

  function changed() {
    setPreview(null);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || verification || preview?.errorCount) return;
    if (!/^(0[1-9]|1[0-2])\/(20\d{2}|2100)$/.test(month)) {
      setError("Hãy chọn tháng theo định dạng mm/yyyy.");
      return;
    }
    const body = new FormData(event.currentTarget);
    const workbook = body.get("file");
    if (!(workbook instanceof File) || !workbook.size || !workbook.name.toLowerCase().endsWith(".xlsx")) {
      setError("Hãy chọn tệp Excel định dạng .xlsx.");
      return;
    }
    if (workbook.size > 4 * 1024 * 1024) {
      setError("Dung lượng tệp tối đa là 4 MB.");
      return;
    }
    const [number, year] = month.split("/");
    body.set("month", `${year}-${number}`);
    body.set("keyword", String(body.get("keyword") ?? "").trim().toUpperCase());
    for (const { name } of columns) {
      const value = String(body.get(name) ?? "").trim().toUpperCase();
      if (value) body.set(name, value);
      else body.delete(name);
    }
    if (!body.get("lastRow")) body.delete("lastRow");
    if (preview) body.set("checksum", preview.checksum);

    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/payroll/cycles/import/${preview ? "commit" : "preview"}`, { method: "POST", body });
      const result = await response.json().catch(() => null);
      if (response.ok && result) {
        if (preview) {
          router.push(payrollCycleDetailUrl(payrollCyclePath, result.id as string));
          router.refresh();
        } else setPreview(result as Preview);
        return;
      }
      if (result?.code === "two_factor_step_up_required") {
        const status = await getTwoFactorStatus();
        if (status.ok) setVerification(status.data);
        else setError(status.error);
        return;
      }
      if (response.status === 409) setPreview(null);
      const message = typeof result?.message === "string" ? result.message : Array.isArray(result?.message) ? result.message.join(". ") : "";
      if (response.status === 401) setError("Phiên đăng nhập đã hết hạn.");
      else if (response.status === 403) setError("Tài khoản hiện tại không có quyền nhập bảng lương.");
      else if (response.status === 413) setError("Dung lượng tệp tối đa là 4 MB.");
      else setError(message || "Không xử lý được tệp bảng lương. Vui lòng thử lại.");
    } catch {
      setError("Không xử lý được tệp bảng lương. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.topBar}>
        <h2>Import bảng lương</h2>
        <Link href={payrollImportHistoryPath}>Lịch sử import bảng lương</Link>
      </div>
      <form className={styles.form} onSubmit={submit} onChange={changed} hidden={Boolean(verification)}>
        <div className={styles.workspace}>
          <div className={styles.body}>
            <fieldset className={styles.fields} disabled={busy}>
              <FormField label="Đính kèm file Excel .xlsx" helpText="Tối đa 4 MB. Dữ liệu được đọc từ trang tính đầu tiên.">
                <FormInput name="file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required />
              </FormField>
              <section className={styles.section} aria-labelledby="payroll-import-general">
                <h3 id="payroll-import-general">Thông tin chung</h3>
                <FormField label="Tên bảng lương"><FormInput name="name" defaultValue="Bảng lương" required maxLength={180} /></FormField>
                <FormField label="Từ khóa đại diện">
                  <FormInput name="keyword" required maxLength={64} pattern="[A-Za-z_][A-Za-z0-9_]{0,63}"
                    autoCapitalize="characters" placeholder="VD: LUONG_THANG" />
                </FormField>
                <div className={styles.two}>
                  <FormMonthPicker label="Tháng import" value={month} currentYear={Number(currentMonth.slice(-4))} disabled={busy}
                    onChange={(value) => { setMonth(value); changed(); }} />
                  <fieldset className={styles.kind}>
                    <legend>Loại bảng lương</legend>
                    <label><input name="kind" type="radio" value="primary" defaultChecked /> Chính</label>
                    <label><input name="kind" type="radio" value="secondary" /> Phụ</label>
                  </fieldset>
                </div>
              </section>
              <section className={styles.section} aria-labelledby="payroll-import-mapping">
                <h3 id="payroll-import-mapping">Thông tin hàng cột</h3>
                <FormField label="Hàng tiêu đề"><FormInput name="headerRow" type="number" defaultValue={1} required min={1} max={5000} /></FormField>
                <div className={styles.two}>
                  <FormField label="Dữ liệu từ hàng"><FormInput name="firstRow" type="number" defaultValue={2} required min={2} max={5000} /></FormField>
                  <FormField label="Đến hàng"><FormInput name="lastRow" type="number" placeholder="Đến hết tệp" min={2} max={5000} /></FormField>
                </div>
                <table className={styles.mapping}>
                  <thead><tr><th>Trường dữ liệu</th><th>Cột Excel</th></tr></thead>
                  <tbody>{columns.map(({ name, label, initial, required }) => (
                    <tr key={name}>
                      <th scope="row">{label}{required && <span aria-hidden="true"> *</span>}</th>
                      <td><FormInput name={name} aria-label={`Cột ${label.toLowerCase()}`} defaultValue={initial}
                        placeholder={required ? undefined : "Tùy chọn"} autoCapitalize="characters" maxLength={2}
                        pattern="[A-Za-z]{1,2}" required={required} /></td>
                    </tr>
                  ))}</tbody>
                </table>
                <p>Các cột chưa ánh xạ có tiêu đề sẽ được giữ trong chi tiết bảng lương.</p>
              </section>
            </fieldset>
            {error && <p className={styles.errors} role="alert">{error}</p>}
          </div>
          {preview && <aside className={styles.review} aria-labelledby="payroll-import-result">
            <h3 id="payroll-import-result">Kết quả xem trước</h3>
            <p role="status">{preview.employees} nhân sự hợp lệ · Thực lĩnh {formatPayrollAmount(preview.total)} ₫ · {preview.errorCount} lỗi</p>
            {preview.issues.length > 0 && <ul className={styles.errors} aria-label="Lỗi tệp Excel">
              {preview.issues.map(({ row, message }, index) => <li key={index}>Hàng {row} · {message}</li>)}
            </ul>}
            {preview.preview.length > 0 && <table className={styles.preview}>
              <thead><tr><th>Hàng</th><th>Mã nhân sự</th><th>Họ và tên</th><th>Thực lĩnh</th></tr></thead>
              <tbody>{preview.preview.map((row) => <tr key={row.row}>
                <td>{row.row}</td><td>{row.code}</td><td>{row.name}</td><td>{formatPayrollAmount(row.net)}</td>
              </tr>)}</tbody>
            </table>}
          </aside>}
        </div>
        <ToolbarActions className={styles.footer}>
          <Button type="submit" variant="primary" isLoading={busy} disabled={Boolean(preview?.errorCount)}>
            {preview && !preview.errorCount ? "Cập nhật" : "Xem trước"}
          </Button>
          {busy ? <Button disabled>Hủy bỏ</Button> : <Link className={styles.cancel} href={payrollCyclePath}>Hủy bỏ</Link>}
        </ToolbarActions>
      </form>
      {verification && <div className={styles.body}>
        <TwoFactorPanel mode="login" status={verification} onDone={() => setVerification(null)} />
      </div>}
    </main>
  );
}
