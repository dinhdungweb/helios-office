"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, ToolbarActions } from "@/components/ui/primitives";
import type { PayrollDatasetSummary } from "@/lib/payroll-template";
import { getTwoFactorStatus, type TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-import.module.css";

const functions = [
  ["GET_DATA_VALUE", "Lấy duy nhất giá trị"], ["SUM_DATA_VALUE", "Giá trị tổng"], ["MIN_DATA_VALUE", "Giá trị nhỏ nhất"],
  ["MAX_DATA_VALUE", "Giá trị lớn nhất"], ["AVG_DATA_VALUE", "Giá trị trung bình"]
];
const required = (label: string) => <>{label} <em className={styles.required}>*</em></>;

export function PayrollDatasetImport({ kind, id, returnTo, datasets }: {
  kind: "templates" | "cycles"; id: string; returnTo: string; datasets: PayrollDatasetSummary[];
}) {
  const router = useRouter();
  const [datasetId, setDatasetId] = useState("");
  const [name, setName] = useState("Bảng lương");
  const [keyword, setKeyword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);

  function choose(value: string) {
    setDatasetId(value);
    const dataset = datasets.find((row) => row.id === value);
    if (dataset) { setName(dataset.name); setKeyword(dataset.keyword); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || verification) return;
    const body = new FormData(event.currentTarget);
    const file = body.get("file");
    if (!(file instanceof File) || !file.size || !file.name.toLowerCase().endsWith(".xlsx") || file.size > 4 * 1024 * 1024) {
      setError("Chọn tệp Excel .xlsx có dung lượng tối đa 4 MB.");
      return;
    }
    body.set("datasetId", datasetId);
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/payroll/${kind}/${encodeURIComponent(id)}/datasets`, { method: "POST", body });
      if (response.ok) { router.replace(returnTo as Route); router.refresh(); return; }
      const result = await response.json().catch(() => null) as { code?: string; message?: string | string[] } | null;
      if (result?.code === "two_factor_step_up_required") {
        const status = await getTwoFactorStatus();
        if (status.ok) setVerification(status.data);
        else setError(status.error);
        return;
      }
      const message = Array.isArray(result?.message) ? result.message.join(". ") : result?.message;
      setError(response.status === 401 ? "Phiên đăng nhập đã hết hạn."
        : response.status === 413 ? "Tệp Excel vượt quá dung lượng cho phép."
          : message || "Không import được dữ liệu. Vui lòng thử lại.");
    } catch {
      setError("Không import được dữ liệu. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return <section className={styles.page}>
    <header className={styles.topBar}><h2>Import dữ liệu tính toán lương</h2></header>
    <form className={styles.form} onSubmit={submit} hidden={Boolean(verification)}>
      <div className={styles.fieldImportBody}>
        <div className={styles.datasetColumns}>
          <div className={styles.fields}>
            <p>Chú ý: Trường dữ liệu tương ứng từ file excel bạn có để thực hiện import dữ liệu sử dụng để tính toán lương</p>
            <p>Hàng tiêu đề là dòng thứ nhất và dữ liệu file không quá 1000 dòng (nếu vượt quá hệ thống sẽ loại bỏ các dòng &gt; 1000).</p>
            <FormField label="Đính kèm file excel .xlsx"><FormInput name="file" type="file" accept=".xlsx" required disabled={busy} /></FormField>
            <div className="form-field"><span>DATA</span>
              <FormSelect ariaLabel="DATA" menuLabel="Dữ liệu đã import" placeholder="Chọn" value={datasetId} disabled={busy}
                options={[{ value: "", label: "Chọn" }, ...datasets.map((row) => ({ value: row.id, label: `${row.name} (${row.keyword})` }))]}
                onValueChange={choose} />
            </div>
            <FormField label={required("Tên dữ liệu import")}>
              <FormInput name="name" required maxLength={120} value={name} disabled={busy} onChange={(event) => setName(event.target.value)} />
            </FormField>
            <FormField label={required("Từ khóa đại diện")}>
              <FormInput name="keyword" required maxLength={64} pattern="[A-Za-z_][A-Za-z0-9_]*" title="Chữ không dấu, số và dấu gạch dưới"
                value={keyword} disabled={busy} onChange={(event) => setKeyword(event.target.value.toUpperCase())} />
            </FormField>
            <div className={styles.two}>
              <FormField label="Từ hàng"><FormInput name="firstRow" type="number" min={2} max={5000} defaultValue={2} required disabled={busy} /></FormField>
              <FormField label="Đến hàng"><FormInput name="lastRow" type="number" min={2} max={5000} disabled={busy} /></FormField>
            </div>
            {error && <p role="alert" className={styles.fieldImportError}>{error}</p>}
          </div>
          <aside className={styles.datasetGuide} aria-labelledby="payroll-dataset-guide">
            <h3 id="payroll-dataset-guide">Cách lấy dữ liệu từ DATA đã Import</h3>
            <p>Sau khi import xong, bạn có thể sử dụng các hàm dưới đây để truy xuất dữ liệu từ file đã nhập</p>
            <ul>{functions.map(([key, label]) => <li key={key}><code>{key}</code>: {label}</li>)}</ul>
            <p>Có hàm <code>DATA_FIELD(&quot;Tên cột trong file&quot;)</code>: dùng để nhập trong điều kiện</p>
            <p>Tham số trong các hàm: <code>GET_DATA_VALUE(&lt;Tên dữ liệu&gt;, &lt;Tên cột trong file&gt;, &lt;Điều kiện&gt;)</code></p>
            <ul>
              <li>Tên dữ liệu(Bắt buộc): Là từ khóa đại diện bạn đã nhập khi import (Ví dụ: &quot;BL_012025&quot;)</li>
              <li>Tên cột trong file(Bắt buộc): Là tiêu đề cột trong file Excel (Ví dụ: &quot;Total salary and Allowance&quot;)</li>
              <li>Điều kiện (Không bắt buộc): Lọc dữ liệu dựa trên một điều kiện nhất định</li>
            </ul>
            <p>Ví dụ 1: Lấy tổng lương của nhân viên có mức lương trên 10 triệu</p>
            <p><code>GET_DATA_VALUE(&quot;BL_012025&quot;, &quot;Total salary and Allowance&quot;, DATA_FIELD(&quot;Mã nhân viên&quot;) = PERSONNEL_CODE)</code></p>
            <p>Hàm trên sẽ lấy lương của nhân viên có Mã nhân viên bằng với từ khóa cột PERSONNEL_CODE trong bảng lương.</p>
          </aside>
        </div>
      </div>
      <ToolbarActions className={styles.fieldImportFooter}>
        <Button type="submit" variant="primary" isLoading={busy}>CẬP NHẬT</Button>
        <Link className="secondary-button" href={returnTo as Route}>HỦY BỎ</Link>
      </ToolbarActions>
    </form>
    {verification && <div className={styles.fieldImportBody}>
      <TwoFactorPanel mode="login" status={verification} onDone={() => setVerification(null)} />
    </div>}
  </section>;
}
