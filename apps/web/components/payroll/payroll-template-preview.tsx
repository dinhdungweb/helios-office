"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, ModalDialog, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { Plus, X } from "@/lib/icons";
import {
  payrollAggregates, payrollSources, payrollSystems, payrollTemplatePath, pieceworkAmountKey,
  type PayrollColumn, type PayrollPreview, type PayrollSegment, type PayrollTemplateDetail
} from "@/lib/payroll-template";
import { archivePayrollTemplateAction, previewPayrollAction, savePayrollTemplateAction } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-template-preview.module.css";

type DraftColumn = PayrollColumn & { id: number };
type DraftSegment = PayrollSegment & { id: number };

const exampleColumns: DraftColumn[] = [
  { id: 1, key: "SALARY_TYPE_CB", label: "Lương cơ bản", source: "system", value: "SALARY_TYPE_CB", aggregate: "last", showOnPayslip: false },
  { id: 2, key: "NUMBER_WORKDAY", label: "Công chuẩn", source: "system", value: "NUMBER_WORKDAY", aggregate: "last", showOnPayslip: false },
  { id: 3, key: "CAL_WORKDAY", label: "Công làm việc", source: "system", value: "CAL_WORKDAY", aggregate: "sum", showOnPayslip: true },
  { id: 4, key: "LUONG_NGAY_CONG", label: "Lương ngày công", source: "formula", value: "SALARY_TYPE_CB/NUMBER_WORKDAY*CAL_WORKDAY", aggregate: "sum", showOnPayslip: true }
];

const exampleSegments: DraftSegment[] = [
  { id: 1, systemValues: { SALARY_TYPE_CB: "10000000", NUMBER_WORKDAY: "20", CAL_WORKDAY: "8" }, importedValues: {} },
  { id: 2, systemValues: { SALARY_TYPE_CB: "12500000", NUMBER_WORKDAY: "20", CAL_WORKDAY: "10" }, importedValues: {} }
];

const sourceOptions = [
  ...payrollSystems.map(({ value, label }) => ({ value: `system:${value}`, label })),
  ...payrollSources.filter(({ value }) => value !== "system")
];
const aggregateOptions = [...payrollAggregates];
const emptyColumn: DraftColumn = { id: 1, key: "", label: "", source: "import", aggregate: "sum", showOnPayslip: true };
const emptySegment: DraftSegment = { id: 1, systemValues: {}, importedValues: {} };

function displayNumber(value: string) {
  const [whole, fraction] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return fraction === undefined ? grouped : `${grouped},${fraction}`;
}

export function PayrollTemplatePreview({ mode, template, allowManualCode = true }: {
  mode: "preview" | "template"; template?: PayrollTemplateDetail; allowManualCode?: boolean;
}) {
  const router = useRouter();
  const archiveDialog = useRef<HTMLDialogElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);
  const demo = mode === "preview";
  const snapshot = template?.snapshot;
  const readOnly = Boolean(template && (template.archivedAt || template.currentVersion !== snapshot?.number));
  const [name, setName] = useState(snapshot?.name ?? "");
  const [code, setCode] = useState(template?.code ?? "");
  const [columns, setColumns] = useState<DraftColumn[]>(() => snapshot
    ? snapshot.columns.map((column, index) => ({ ...column, id: index + 1 })) : demo ? exampleColumns : [emptyColumn]);
  const [segments, setSegments] = useState(demo ? exampleSegments : [emptySegment]);
  const [nextColumn, setNextColumn] = useState(columns.length + 1);
  const [nextSegment, setNextSegment] = useState(segments.length + 1);
  const [preview, setPreview] = useState<PayrollPreview | null>(null);
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const [pending, setPending] = useState<"preview" | "save" | "archive" | null>(null);
  const [notice, setNotice] = useState("");
  const busy = pending !== null;

  const payloadColumns = columns.map(({ key, label, source, value, aggregate, aggregateFormula, inputType, showOnPayslip }) => ({
    key: key.trim(), label: label.trim(), source, value: value?.trim(), aggregate, aggregateFormula: aggregateFormula?.trim(), inputType, showOnPayslip
  }));
  const systemInputs = [...new Set(columns.flatMap((column) => column.source === "system" && column.value ? [column.value] : []))];
  const importedColumns = columns.filter((column) => column.source === "import");

  function clearResult() {
    setPreview(null);
    setError("");
  }

  function updateColumn(id: number, patch: Partial<PayrollColumn>) {
    clearResult();
    setColumns((current) => current.map((column) => column.id === id ? { ...column, ...patch } : column));
  }

  function addColumn() {
    clearResult();
    setColumns([...columns, { id: nextColumn, key: "", label: "", source: "import", aggregate: "sum", showOnPayslip: true }]);
    setNextColumn(nextColumn + 1);
  }

  function addSegment() {
    clearResult();
    setSegments([...segments, { id: nextSegment, systemValues: {}, importedValues: {} }]);
    setNextSegment(nextSegment + 1);
  }

  function updateSegment(id: number, source: "systemValues" | "importedValues", key: string, value: string) {
    clearResult();
    setSegments((current) => current.map((segment) =>
      segment.id === id ? { ...segment, [source]: { ...segment[source], [key]: value } } : segment
    ));
  }

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearResult();
    setPending("preview");
    try {
      const result = await previewPayrollAction({
        columns: payloadColumns,
        segments: segments.map(({ systemValues, importedValues }) => ({
          systemValues: Object.fromEntries(systemInputs.map((key) => [key, systemValues[key]?.trim() ?? ""])),
          importedValues: Object.fromEntries(importedColumns.map(({ key, id }) => [key.trim().toUpperCase(), importedValues[id]?.trim() ?? ""]))
        }))
      });
      if (result.ok) {
        setPreview(result.data);
      } else {
        setError(result.error);
        setVerification(result.verification ?? null);
      }
    } catch {
      setError("Không tính thử được. Vui lòng thử lại sau.");
    } finally {
      setPending(null);
    }
  }

  async function mutate(action: "save" | "archive") {
    if (demo || readOnly || busy || verification) return;
    if (action === "save" && (!nameField.current?.reportValidity() || !codeField.current?.reportValidity())) return;
    setPending(action);
    setNotice("");
    setError("");
    archiveDialog.current?.close();
    try {
      const result = action === "archive" && template
        ? await archivePayrollTemplateAction(template.id, template.currentVersion)
        : await savePayrollTemplateAction({ name: name.trim(), columns: payloadColumns },
          template ? { id: template.id, expectedVersion: template.currentVersion } : { code: allowManualCode ? code.trim() || undefined : undefined });
      if (!result.ok) {
        setError(result.error);
        setVerification(result.verification ?? null);
        return;
      }
      if (action === "archive") {
        router.push(payrollTemplatePath);
        return;
      }
      setNotice(`Đã lưu phiên bản ${result.data.currentVersion}.`);
      router.replace(`${payrollTemplatePath}?id=${result.data.id}`);
    } catch {
      setError("Không cập nhật được mẫu bảng lương. Vui lòng thử lại sau.");
    } finally {
      setPending(null);
    }
  }

  return (
    <main className={styles.workspace} aria-label="Loại bảng lương">
      <header className={`${styles.header} ${styles.navigation}`}>
        <Link className="secondary-button" href={payrollTemplatePath}>Danh sách mẫu</Link>
        {template && snapshot && (
          <ToolbarActions>
            <FormSelect ariaLabel="Phiên bản mẫu" menuLabel="Phiên bản mẫu" placeholder="Chọn phiên bản" className={styles.versions} floating
              defaultValue={String(snapshot.number)} disabled={busy}
              options={template.versions.map(({ number }) => ({
                value: String(number), label: `Phiên bản ${number}${number === template.currentVersion ? " (mới nhất)" : ""}`
              }))}
              onValueChange={(number) => router.push(`${payrollTemplatePath}?id=${template.id}&version=${number}`)} />
            {!readOnly && <Button disabled={busy || Boolean(verification)} onClick={() => archiveDialog.current?.showModal()}>Ngừng sử dụng</Button>}
          </ToolbarActions>
        )}
      </header>
      <form onSubmit={calculate}>
        <fieldset className={styles.fields} disabled={busy || Boolean(verification)}>
          {!demo && (
            <section className={styles.panel} aria-labelledby="payroll-metadata">
              <header className={`${styles.header} ${styles.editorSection}`}><h2 id="payroll-metadata">Thông tin chung</h2></header>
              {readOnly && <p>{template?.archivedAt ? "Mẫu đã ngừng sử dụng." : "Đang xem phiên bản cũ."}</p>}
              <div className={styles.metadata}>
                <FormField label="Mã loại bảng lương">
                  <FormInput ref={codeField} readOnly={Boolean(template) || !allowManualCode} maxLength={40} pattern="[A-Za-z][A-Za-z0-9_]{0,39}"
                    placeholder="Tự sinh khi lưu" value={code} onChange={(event) => setCode(event.target.value)} />
                </FormField>
                <FormField label="Tên bảng lương">
                  <FormInput ref={nameField} readOnly={readOnly} required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
                </FormField>
              </div>
            </section>
          )}
          <fieldset className={`${styles.fields}${readOnly ? ` ${styles.readOnlyColumns}` : ""}`} disabled={readOnly}>
          <section className={styles.panel} aria-labelledby="payroll-columns">
            <header className={`${styles.header} ${styles.editorSection}`}>
              {demo ? <h1 id="payroll-columns">Tính thử mẫu bảng lương</h1> : <h2 id="payroll-columns">Cấu hình danh sách cột</h2>}
            </header>
            <p>Công thức dùng từ khóa cột, các phép +, −, ×, ÷ và hàm IF, SUM, MIN, MAX, ROUND. Nhập phép nhân bằng * và phép chia bằng /.</p>
            <ResponsiveTable label="Các cột mẫu lương">
              <table className={styles.columns}>
                <thead><tr><th>Cột</th><th>Giá trị cột</th><th>Tiêu đề cột</th><th>Từ khóa cột</th><th>Cách tính (công thức/hằng số)</th><th>Tổng hợp khi tách dòng</th><th>Phiếu lương</th>{!readOnly && <th><span className={styles.hidden}>Thao tác</span></th>}</tr></thead>
                <tbody>
                  {columns.map((column, index) => (
                    <tr key={column.id}>
                      <th scope="row">{(index >= 26 ? "A" : "") + String.fromCharCode(65 + index % 26)}</th>
                      <td><FormSelect ariaLabel={`Giá trị cột ${index + 1}`} menuLabel="Giá trị cột" placeholder="Chọn giá trị cột" floating
                        defaultValue={column.source === "system" ? `system:${column.value}` : column.source}
                        options={sourceOptions} onValueChange={(value) => {
                          const [source, variable] = value.split(":");
                          if (source === column.source && (source !== "system" || variable === column.value)) return;
                          updateColumn(column.id, { source: source as PayrollColumn["source"], value: variable, inputType: undefined,
                            ...(variable === pieceworkAmountKey && { aggregate: "sum", aggregateFormula: undefined }) });
                        }} />
                        {column.source === "import" && <FormSelect ariaLabel={`Kiểu nhập cột ${index + 1}`} menuLabel="Kiểu dữ liệu" placeholder="Chọn kiểu"
                          defaultValue={column.inputType ?? "number"} options={[{ value: "number", label: "Số" }, { value: "text", label: "Chữ" }]} floating
                          onValueChange={(value) => updateColumn(column.id, value === "text"
                            ? { inputType: "text", aggregate: "last", aggregateFormula: undefined } : { inputType: undefined })} />}
                      </td>
                      <td><FormInput aria-label={`Tiêu đề cột ${index + 1}`} required maxLength={100} value={column.label} onChange={(event) => updateColumn(column.id, { label: event.target.value })} /></td>
                      <td><FormInput aria-label={`Từ khóa cột ${index + 1}`} required maxLength={40} pattern="[A-Za-z][A-Za-z0-9_]{0,39}" value={column.key} onChange={(event) => updateColumn(column.id, { key: event.target.value })} /></td>
                      <td>
                        <FormInput aria-label={`Cách tính cột ${index + 1}`} disabled={column.source === "system" || column.source === "import"}
                          required maxLength={500} inputMode={column.source === "constant" ? "decimal" : "text"}
                          value={column.source === "system" ? "" : column.value ?? ""}
                          onChange={(event) => updateColumn(column.id, { value: event.target.value })} />
                      </td>
                      <td><FormSelect key={`${column.inputType}:${column.value === pieceworkAmountKey}`} ariaLabel={`Tổng hợp cột ${index + 1}`} menuLabel="Tổng hợp dòng" placeholder="Chọn cách tổng hợp" floating
                        disabled={column.inputType === "text" || column.value === pieceworkAmountKey} defaultValue={column.aggregate} options={aggregateOptions} onValueChange={(aggregate) => updateColumn(column.id, { aggregate: aggregate as PayrollColumn["aggregate"] })} />
                        {column.inputType !== "text" && column.value !== pieceworkAmountKey && <FormInput aria-label={`Công thức tổng hợp cột ${index + 1}`} placeholder="Công thức tổng hợp"
                          maxLength={500} value={column.aggregateFormula ?? ""} onChange={(event) => updateColumn(column.id, { aggregateFormula: event.target.value })} />}
                      </td>
                      <td className={styles.center}><input type="checkbox" aria-label={`Hiện cột ${index + 1} trên phiếu lương`} checked={column.showOnPayslip} onChange={(event) => updateColumn(column.id, { showOnPayslip: event.target.checked })} /></td>
                      {!readOnly && <td><Button variant="text" aria-label={`Xóa cột ${index + 1}`} disabled={columns.length === 1} onClick={() => { clearResult(); setColumns(columns.filter(({ id }) => id !== column.id)); }}><X size={16} aria-hidden="true" /></Button></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTable>
            {!readOnly && <div><Button onClick={addColumn} disabled={columns.length >= 50} icon={<Plus size={16} aria-hidden="true" />}>Thêm cột</Button></div>}
          </section>
          </fieldset>
          <section className={styles.panel} aria-labelledby="payroll-segments">
            <header className={styles.header}>
              <h2 id="payroll-segments">Dữ liệu tính thử</h2>
              <Button onClick={addSegment} disabled={segments.length >= 30} icon={<Plus size={16} aria-hidden="true" />}>Thêm dòng</Button>
            </header>
            <p>Mỗi dòng là một giai đoạn lương, xếp từ cũ đến mới. Dùng dấu chấm cho phần thập phân.</p>
            <ResponsiveTable label="Dữ liệu theo giai đoạn">
              <table>
                <thead><tr><th>Giai đoạn</th>{systemInputs.map((key) => <th key={key}>{payrollSystems.find(({ value }) => value === key)?.label}</th>)}{importedColumns.map(({ id, label }) => <th key={id}>{label || "Cột nhập tay"}</th>)}<th><span className={styles.hidden}>Thao tác</span></th></tr></thead>
                <tbody>
                  {segments.map((segment, index) => (
                    <tr key={segment.id}>
                      <th scope="row">Dòng {index + 1}</th>
                      {systemInputs.map((key) => (
                        <td key={key}><FormInput aria-label={`${payrollSystems.find(({ value }) => value === key)?.label}, dòng ${index + 1}`} required inputMode="decimal" value={segment.systemValues[key] ?? ""} onChange={(event) => updateSegment(segment.id, "systemValues", key, event.target.value)} /></td>
                      ))}
                      {importedColumns.map(({ id, label, inputType }) => (
                        <td key={id}><FormInput aria-label={`${label || "Cột nhập tay"}, dòng ${index + 1}`} required inputMode={inputType === "text" ? "text" : "decimal"} value={segment.importedValues[id] ?? ""} onChange={(event) => updateSegment(segment.id, "importedValues", String(id), event.target.value)} /></td>
                      ))}
                      <td><Button variant="text" aria-label={`Xóa dòng ${index + 1}`} disabled={segments.length === 1} onClick={() => { clearResult(); setSegments(segments.filter(({ id }) => id !== segment.id)); }}><X size={16} aria-hidden="true" /></Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTable>
            <ToolbarActions>
              <Button type="submit" variant={demo || readOnly ? "primary" : "secondary"} isLoading={pending === "preview"}>Tính thử</Button>
            </ToolbarActions>
          </section>
        </fieldset>
      </form>
      {!demo && !readOnly && (
        <footer className={styles.editorFooter}>
          <Button variant="primary" onClick={() => void mutate("save")} isLoading={pending === "save"} disabled={busy || Boolean(verification)}>Cập nhật</Button>
          <Link className="secondary-button" href={payrollTemplatePath}>Hủy bỏ</Link>
        </footer>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {template && !readOnly && (
        <ModalDialog ref={archiveDialog} title="Ngừng sử dụng mẫu bảng lương" onCloseRequest={() => archiveDialog.current?.close()}>
          <div className={styles.confirmation}>
            <p>Mẫu {template.name} sẽ được chuyển sang trạng thái ngừng sử dụng. Bạn vẫn có thể xem các phiên bản đã lưu.</p>
            <ToolbarActions>
              <Button autoFocus onClick={() => archiveDialog.current?.close()}>Hủy</Button>
              <Button variant="primary" onClick={() => void mutate("archive")}>Xác nhận ngừng sử dụng</Button>
            </ToolbarActions>
          </div>
        </ModalDialog>
      )}
      {verification && (
        <section className={styles.panel} aria-label="Xác thực bảo mật 2 lớp">
          <TwoFactorPanel mode="login" status={verification} onDone={() => { setVerification(null); setError(""); }} />
          <Button onClick={() => { setVerification(null); setError(""); }}>Hủy xác thực</Button>
        </section>
      )}
      {preview && (
        <section className={styles.panel} aria-labelledby="payroll-preview-result">
          <header className={styles.header}><h2 id="payroll-preview-result">Kết quả tính thử</h2></header>
          <p role="status">Đã tính {preview.segments.length} dòng dữ liệu.</p>
          <ResponsiveTable label="Kết quả theo cột">
            <table className={styles.results}>
              <thead><tr><th>Giai đoạn</th>{preview.columns.map(({ key, label }) => <th key={key}>{label}</th>)}</tr></thead>
              <tbody>{preview.segments.map((row, index) => <tr key={index}><th scope="row">Dòng {index + 1}</th>{preview.columns.map(({ key }) => <td key={key}>{displayNumber(row[key])}</td>)}</tr>)}</tbody>
              <tfoot><tr><th scope="row">Tổng hợp</th>{preview.columns.map(({ key }) => <td key={key}>{displayNumber(preview.totals[key])}</td>)}</tr></tfoot>
            </table>
          </ResponsiveTable>
        </section>
      )}
    </main>
  );
}
