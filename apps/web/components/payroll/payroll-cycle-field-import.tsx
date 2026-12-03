"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, IconButton, ToolbarActions } from "@/components/ui/primitives";
import { Plus, X } from "@/lib/icons";
import { payrollCycleDetailUrl, payrollCyclePath } from "@/lib/payroll-cycle";
import { getTwoFactorStatus, type TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-import.module.css";

const splitOptions = [
  { value: "all", label: "Import vào tất cả các dòng" },
  { value: "first", label: "Chỉ import vào dòng đầu" },
  { value: "last", label: "Chỉ import vào dòng cuối" }
];
const writeOptions = [{ value: "overwrite", label: "Ghi đè" }, { value: "empty", label: "Chỉ ghi vào ô trống" }];
const visibilityOptions = [{ value: "no", label: "Không" }, { value: "yes", label: "Có" }];

export function PayrollCycleFieldImport({ id, fields, notes }: { id: string; fields: { value: string; label: string }[]; notes: boolean }) {
  const router = useRouter();
  const returnTo = payrollCycleDetailUrl(payrollCyclePath, id, "items");
  const [rows, setRows] = useState(["first"]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || verification) return;
    const data = new FormData(event.currentTarget);
    const file = data.get("file");
    if (!(file instanceof File) || !file.size || !file.name.toLowerCase().endsWith(".xlsx") || file.size > 4 * 1024 * 1024) {
      setError("Chọn tệp Excel .xlsx có dung lượng tối đa 4 MB.");
      return;
    }
    const column = (name: string) => String(data.get(name) ?? "").trim().toUpperCase();
    const mappings = rows.map((row) => ({
      field: data.get(`field-${row}`), column: column(`column-${row}`),
      split: data.get(`split-${row}`), write: notes ? "overwrite" : data.get(`write-${row}`),
      employeeVisible: data.get(`visibility-${row}`) === "yes"
    }));
    if (mappings.some(({ field }) => !field)) { setError("Chọn trường dữ liệu cho mỗi cột."); return; }
    const body = new FormData();
    body.set("file", file);
    body.set("options", JSON.stringify({
      firstRow: Number(data.get("firstRow")), lastRow: data.get("lastRow") ? Number(data.get("lastRow")) : undefined,
      codeColumn: column("codeColumn"), mappings
    }));

    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/payroll/cycles/${encodeURIComponent(id)}/import${notes ? "?mode=notes" : ""}`, { method: "POST", body });
      if (response.ok) { router.replace(returnTo); return; }
      const result = await response.json().catch(() => null) as { code?: string; message?: string } | null;
      if (result?.code === "two_factor_step_up_required") {
        const status = await getTwoFactorStatus();
        if (status.ok) setVerification(status.data);
        else setError(status.error);
        return;
      }
      setError(response.status === 403 ? "Cần quyền quản lý toàn bộ bảng lương."
        : response.status === 401 ? "Phiên đăng nhập đã hết hạn."
          : response.status === 413 ? "Tệp Excel vượt quá dung lượng cho phép."
            : result?.message || "Không import được dữ liệu. Vui lòng thử lại.");
    } catch {
      setError("Không import được dữ liệu. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return <section className={styles.page}>
    <header className={styles.topBar}><h2>{notes ? "Import ghi chú các trường" : "Import giá trị các trường"}</h2></header>
    <form className={styles.form} onSubmit={submit} hidden={Boolean(verification)}>
      <div className={styles.fieldImportBody}>
        <div className={styles.fields}>
          <p>Chọn các trường dữ liệu tương ứng từ tệp Excel để cập nhật bảng lương.</p>
          <FormField label="Đính kèm file Excel .xlsx">
            <FormInput name="file" type="file" accept=".xlsx" required disabled={busy} />
          </FormField>
          <FormField label="Cột mã nhân viên trong Excel">
            <FormInput name="codeColumn" defaultValue="A" required maxLength={2} pattern="[A-Za-z]{1,2}" disabled={busy} />
          </FormField>
          <div className={styles.two}>
            <FormField label="Từ hàng"><FormInput name="firstRow" type="number" min={2} defaultValue={2} required disabled={busy} /></FormField>
            <FormField label="Đến hàng"><FormInput name="lastRow" type="number" min={2} disabled={busy} /></FormField>
          </div>
        </div>
        {rows.map((row, index) => <div className={styles.fieldImportMapping} key={row}>
          <div className="form-field"><span>Trường</span>
            <FormSelect ariaLabel={`Trường dòng ${index + 1}`} menuLabel="Các trường có thể nhập"
              placeholder="Trường dữ liệu" name={`field-${row}`} options={fields} disabled={busy} />
          </div>
          <FormField label="Cột">
            <FormInput name={`column-${row}`} maxLength={2} pattern="[A-Za-z]{1,2}" required disabled={busy} />
          </FormField>
          <div className="form-field"><span>Khi nhân sự tách dòng</span>
            <FormSelect ariaLabel={`Khi nhân sự tách dòng ${index + 1}`} menuLabel="Chọn dòng tính"
              name={`split-${row}`} placeholder="Chọn dòng tính" defaultValue="all" options={splitOptions} disabled={busy} />
          </div>
          {notes ? <div className="form-field"><span>Nhân sự được xem ghi chú</span>
            <FormSelect ariaLabel={`Nhân sự được xem ghi chú dòng ${index + 1}`} menuLabel="Quyền xem ghi chú"
              name={`visibility-${row}`} placeholder="Nhân sự được xem ghi chú" defaultValue="no" options={visibilityOptions}
              disabled={busy} />
          </div> : <div className="form-field"><span>Cách ghi giá trị</span>
            <FormSelect ariaLabel={`Cách ghi giá trị dòng ${index + 1}`} menuLabel="Cách ghi giá trị"
              name={`write-${row}`} placeholder="Chọn cách ghi" defaultValue="overwrite" options={writeOptions} disabled={busy} />
          </div>}
          <IconButton label={`Bỏ ánh xạ dòng ${index + 1}`} disabled={busy || rows.length === 1}
            onClick={() => setRows(rows.filter((item) => item !== row))}><X size={16} aria-hidden="true" /></IconButton>
        </div>)}
        <IconButton label="Thêm ánh xạ cột" disabled={busy || rows.length >= Math.min(32, fields.length)}
          onClick={() => setRows([...rows, crypto.randomUUID()])}><Plus size={16} aria-hidden="true" /></IconButton>
        {error && <p role="alert" className={styles.fieldImportError}>{error}</p>}
      </div>
      <ToolbarActions className={styles.fieldImportFooter}>
        <Button type="submit" variant="primary" isLoading={busy} disabled={fields.length === 0}>Cập nhật</Button>
        <Link className="secondary-button" href={returnTo}>Hủy bỏ</Link>
      </ToolbarActions>
    </form>
    {verification && <div className={styles.fieldImportBody}>
      <TwoFactorPanel mode="login" status={verification} onDone={() => setVerification(null)} />
    </div>}
  </section>;
}
