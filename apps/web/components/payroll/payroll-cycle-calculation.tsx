"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { Button, FormInput, ModalDialog, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { formatPayrollAmount, type CycleCalculationPreview, type PayrollCycleItems } from "@/lib/payroll-cycle";
import type { PayrollColumn, PayrollSegment, PayrollValues } from "@/lib/payroll-template";
import { dependentCountKey, payrollSystems, pieceworkAmountKey } from "@/lib/payroll-template";
import { previewCycleCalculation, saveCycleCalculation } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-detail.module.css";

type Props = {
  cycleId: string; employeeId: string; name: string; columns: PayrollColumn[];
  automatic?: boolean; outputs: PayrollCycleItems["calculationOutputs"]; saved?: PayrollSegment[]; revision?: string;
};

const empty = (): PayrollSegment => ({ systemValues: {}, importedValues: {} });

export function PayrollCycleCalculationAction(props: Props) {
  const [open, setOpen] = useState(false);
  return <>
    <button className={styles.gridAction} type="button" onClick={() => setOpen(true)}>Nhập số liệu</button>
    {open && <PayrollCycleInputDialog {...props} onClose={() => setOpen(false)} />}
  </>;
}

function CalculationValues({ columns, segments, totals }: { columns: PayrollColumn[]; segments: PayrollValues[]; totals: PayrollValues }) {
  return <ResponsiveTable label="Kết quả các cột">
    <table className={styles.grid}>
      <thead><tr><th>Dòng</th>{columns.map(({ key, label }) => <th key={key}>{label}</th>)}</tr></thead>
      <tbody>{[...segments, totals].map((row, index) => <tr key={index}>
        <th scope="row">{index === segments.length ? "Tổng hợp" : index + 1}</th>
        {columns.map(({ key }) => <td key={key}>{row[key]}</td>)}
      </tr>)}</tbody>
    </table>
  </ResponsiveTable>;
}

export function PayrollCycleInputDialog({ cycleId, employeeId, name, columns, outputs, saved, revision, automatic = false, onClose }: Props & { onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [openedRevision] = useState(revision);
  const [segments, setSegments] = useState<PayrollSegment[]>(saved?.length ? saved : [empty()]);
  const [netKey, setNetKey] = useState(outputs?.netKey ?? "");
  const [grossKey, setGrossKey] = useState(outputs?.grossKey ?? "");
  const [preview, setPreview] = useState<CycleCalculationPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const candidates = columns.filter(({ inputType }) => inputType !== "text").map(({ key, label }) => ({ value: key, label }));
  const systemKeys = [...new Set(columns.flatMap(({ source, value }) => source === "system" && value ? [value] : []))];
  const datesRequired = systemKeys.includes(pieceworkAmountKey) && segments.length > 1;
  const fields = [
    ...systemKeys.filter((key) => !automatic && key !== pieceworkAmountKey && key !== dependentCountKey).map((key) => ({ key, label: payrollSystems.find(({ value }) => value === key)?.label ?? key, bucket: "systemValues" as const, text: false })),
    ...columns.flatMap(({ source, key, label, inputType }) => source === "import" ? [{ key, label, bucket: "importedValues" as const, text: inputType === "text" }] : [])
  ];

  useEffect(() => { dialog.current?.showModal(); }, []);

  function changeValue(index: number, field: typeof fields[number], value: string) {
    setPreview(null);
    setSegments((current) => current.map((segment, cursor) => cursor === index
      ? { ...segment, [field.bucket]: { ...segment[field.bucket], [field.key]: value } }
      : segment));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || verification || !netKey) return;
    const inputs = segments.map((segment) => {
      const normalized = empty();
      for (const { key, bucket, text } of fields) {
        const value = segment[bucket][key]?.trim() ?? "";
        normalized[bucket][key] = text ? value : value.replace(",", ".");
      }
      return { ...normalized, formulaOverrides: segment.formulaOverrides, from: segment.from || undefined, to: segment.to || undefined };
    });
    setBusy(true);
    setError("");
    const input = { employeeId, netKey, grossKey: grossKey || undefined, segments: inputs };
    try {
      if (preview) {
        const result = await saveCycleCalculation(cycleId, input, openedRevision ?? preview.revision);
        if (result.ok) {
          dialog.current?.close();
          router.refresh();
        } else {
          setError(result.error);
          setVerification(result.verification ?? null);
        }
      } else {
        const result = await previewCycleCalculation(cycleId, input);
        if (result.ok) setPreview(result.data);
        else {
          setError(result.error);
          setVerification(result.verification ?? null);
        }
      }
    } catch {
      setError("Không tính được bảng lương. Vui lòng thử lại.");
    } finally { setBusy(false); }
  }

  return <ModalDialog ref={dialog} title={`${saved ? "Sửa số liệu" : "Nhập số liệu"} · ${name}`} className={styles.calculateDialog}
    onClose={onClose} onCloseRequest={() => { if (!busy) dialog.current?.close(); }} onCancel={(event) => { if (busy) event.preventDefault(); }}>
    {verification && <div className={styles.mutationBody}>
      <TwoFactorPanel mode="login" status={verification} onDone={() => { setVerification(null); setError(""); }} />
    </div>}
    <form className={styles.calculationForm} hidden={Boolean(verification)} onSubmit={submit}>
      <div className={styles.calculationBody}>
        <h3>Nhập số liệu</h3>
        {automatic && <p>Dữ liệu hệ thống lấy từ bảng chấm công đã chốt và hồ sơ lương có hiệu lực.</p>}
        <div className={styles.outputFields}>
          <label className="form-field"><span>Cột thực lĩnh</span>
            <FormSelect ariaLabel="Cột thực lĩnh" menuLabel="Cột thực lĩnh" placeholder="Chọn cột thực lĩnh" required floating
              defaultValue={netKey} disabled={Boolean(outputs) || busy} options={candidates} onValueChange={(value) => { setNetKey(value); setPreview(null); }} />
          </label>
          <label className="form-field"><span>Cột tổng thu nhập</span>
            <FormSelect ariaLabel="Cột tổng thu nhập" menuLabel="Cột tổng thu nhập" placeholder="Chọn cột tổng thu nhập" floating
              defaultValue={grossKey} disabled={Boolean(outputs) || busy} options={[{ label: "Để trống", value: "" }, ...candidates]}
              onValueChange={(value) => { setGrossKey(value); setPreview(null); }} />
          </label>
        </div>
        <ResponsiveTable label="Đầu vào từng dòng tính">
          <table className={styles.grid}>
            <thead><tr><th>Dòng</th>{datesRequired && <><th>Từ ngày</th><th>Đến ngày</th></>}{fields.map(({ bucket, key, label }) => <th key={bucket + key}>{label}</th>)}<th>Thao tác</th></tr></thead>
            <tbody>{segments.map((segment, index) => <tr key={index}>
              <th scope="row">{index + 1}</th>
              {datesRequired && (["from", "to"] as const).map((key) => <td key={key}>
                <FormDatePicker floating required placeholder="dd/mm/yyyy" disabled={busy} ariaLabel={`${key === "from" ? "Từ ngày" : "Đến ngày"} dòng ${index + 1}`}
                  defaultValue={segment[key]} onValueChange={(value) => {
                    setPreview(null);
                    setSegments((rows) => rows.map((row, cursor) => cursor === index ? { ...row, [key]: value } : row));
                  }} />
              </td>)}
              {fields.map((field) => <td key={field.bucket + field.key}>
                <FormInput aria-label={`${field.label}, dòng ${index + 1}`} value={segment[field.bucket][field.key] ?? ""}
                  inputMode={field.text ? "text" : "decimal"} required maxLength={120} disabled={busy}
                  onChange={(event) => changeValue(index, field, event.target.value)} />
              </td>)}
              <td><Button variant="text" disabled={busy || segments.length === 1} onClick={() => {
                setSegments((current) => current.filter((_, cursor) => cursor !== index)); setPreview(null);
              }}>Xóa dòng</Button></td>
            </tr>)}</tbody>
          </table>
        </ResponsiveTable>
        <Button disabled={busy || segments.length >= 30} onClick={() => { setSegments((current) => [...current, empty()]); setPreview(null); }}>Thêm dòng</Button>
        {error && <p className={styles.actionError} role="alert">{error}</p>}
        {preview && <section aria-label="Kết quả tính">
          <h3>Kết quả tính</h3>
          <p role="status">Thực lĩnh {formatPayrollAmount(preview.net)} ₫</p>
          <CalculationValues columns={columns} segments={preview.segments} totals={preview.totals} />
        </section>}
      </div>
      <ToolbarActions className={styles.membersFooter}>
        <Button disabled={busy} onClick={() => dialog.current?.close()}>Hủy bỏ</Button>
        <Button type="submit" variant="primary" disabled={!netKey} isLoading={busy}>{preview ? "Lưu kết quả" : "Tính thử"}</Button>
      </ToolbarActions>
    </form>
  </ModalDialog>;
}
