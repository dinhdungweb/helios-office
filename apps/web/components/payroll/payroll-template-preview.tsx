"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, ModalDialog, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { CaretDown, Plus, X } from "@/lib/icons";
import {
  dependentCountKey, payrollAggregates, payrollSources, payrollSystems, payrollTemplatePath, pieceworkAmountKey,
  type PayrollColumn, type PayrollPreview, type PayrollSegment, type PayrollTemplateDetail, type PayrollTemplateDefaults
} from "@/lib/payroll-template";
import { archivePayrollTemplateAction, previewPayrollAction, savePayrollTemplateAction } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-template-preview.module.css";
import { PayrollTemplateGeneralFields } from "./payroll-template-fields";

type DraftColumn = PayrollColumn & { id: number; aggregateMode?: "formula" | PayrollColumn["aggregate"] };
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
const aggregateOptions = [...payrollAggregates, { value: "formula", label: "Công thức" }];
const emptyColumn: DraftColumn = { id: 1, key: "", label: "", source: "import", aggregate: "last", showOnPayslip: true, showInSummary: false, summaryAggregate: "sum" };
const emptySegment: DraftSegment = { id: 1, systemValues: {}, importedValues: {} };

function displayNumber(value: string) {
  const [whole, fraction] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return fraction === undefined ? grouped : `${grouped},${fraction}`;
}

export function PayrollTemplatePreview({ mode, template: source, copy = false, allowManualCode = true }: {
  mode: "preview" | "template"; template?: PayrollTemplateDetail; copy?: boolean; allowManualCode?: boolean;
}) {
  // "Nhân bản" fills a new form from the source and saves nothing until CẬP NHẬT.
  const template = copy ? undefined : source;
  const router = useRouter();
  const archiveDialog = useRef<HTMLDialogElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);
  const columnFields = useRef<HTMLFieldSetElement>(null);
  const demo = mode === "preview";
  const snapshot = source?.snapshot;
  const readOnly = Boolean(template && (template.archivedAt || template.currentVersion !== snapshot?.number));
  const [name, setName] = useState(snapshot?.name ?? "");
  const [code, setCode] = useState(template?.code ?? "");
  const [configuration, setConfiguration] = useState<PayrollTemplateDefaults>(() => snapshot?.configuration ?? {
    keyword: template?.code.toUpperCase() ?? "", source: template ? "manual" : "attendance", departmentIds: [], positionIds: [],
    managerIds: [], followerIds: [], showPayslip: true, description: "", payrollMethod: "day_work"
  });
  const showPreview = demo;
  const [metadataOpen, setMetadataOpen] = useState(true);
  const [columnsOpen, setColumnsOpen] = useState(true);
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

  const payloadColumns = columns.map(({ key, label, source, value, aggregate, aggregateFormula, inputType, showOnPayslip, description, showInSummary, summaryAggregate }) => ({
    key: key.trim(), label: label.trim(), source, value: value?.trim(), aggregate, aggregateFormula: aggregateFormula?.trim(), inputType, showOnPayslip, description, showInSummary, summaryAggregate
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
    setColumns([...columns, { ...emptyColumn, id: nextColumn }]);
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
    if (action === "save") {
      const controls = columnFields.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea") ?? [];
      for (const control of controls) if (!control.reportValidity()) return;
      if (!/^[A-Z_][A-Z0-9_]{0,63}$/.test(configuration.keyword)) { setError("Nhập từ khóa đại diện bằng chữ, số hoặc dấu gạch dưới."); return; }
    }
    setPending(action);
    setNotice("");
    setError("");
    archiveDialog.current?.close();
    try {
      const result = action === "archive" && template
        ? await archivePayrollTemplateAction(template.id, template.currentVersion)
        : await savePayrollTemplateAction({ name: name.trim(), columns: payloadColumns, configuration },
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
      {(demo || (template && readOnly)) && <header className={`${styles.header} ${styles.navigation}`}>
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
      </header>}
      <form onSubmit={calculate} className={styles.editorCanvas} onInvalidCapture={() => { setMetadataOpen(true); setColumnsOpen(true); }}>
        <fieldset className={styles.fields} disabled={busy || Boolean(verification)}>
          {!demo && (
            <section className={styles.panel} aria-labelledby="payroll-metadata">
              <header className={`${styles.header} ${styles.editorSection}`}><h2 id="payroll-metadata"><button type="button" aria-expanded={metadataOpen} aria-controls="payroll-metadata-fields" onClick={() => setMetadataOpen(!metadataOpen)}><CaretDown size={15} />Thông tin chung</button></h2>
                {template && !readOnly && <details className={styles.formOptions}><summary aria-label="Thao tác mẫu bảng lương">⋯</summary><nav>
                  <Link href={payrollTemplatePath}>Danh sách loại bảng lương</Link>
                  <FormSelect ariaLabel="Phiên bản mẫu" menuLabel="Phiên bản mẫu" placeholder="Chọn phiên bản" floating value={String(snapshot?.number)}
                    options={template.versions.map(({ number }) => ({ value: String(number), label: `Phiên bản ${number}` }))}
                    onValueChange={number => router.push(`${payrollTemplatePath}?id=${template.id}&version=${number}`)} />
                  <Button onClick={() => archiveDialog.current?.showModal()}>Ngừng sử dụng</Button>
                </nav></details>}
              </header>
              {readOnly && <p>{template?.archivedAt ? "Mẫu đã ngừng sử dụng." : "Đang xem phiên bản cũ."}</p>}
              <div id="payroll-metadata-fields" className={styles.metadata} hidden={!metadataOpen}>
                <div className={styles.metadataRow}>
                <FormField label={<>Mã loại bảng lương <em className={styles.required}>*</em></>} className={styles.floatingField}>
                  <FormInput ref={codeField} readOnly={Boolean(template) || !allowManualCode} maxLength={40} pattern="[A-Za-z][A-Za-z0-9_]{0,39}"
                    placeholder="Tự sinh khi lưu" value={code} onChange={(event) => setCode(event.target.value)} />
                </FormField>
                <FormField label={<>Tên bảng lương <em className={styles.required}>*</em></>} className={styles.floatingField}>
                  <FormInput ref={nameField} readOnly={readOnly} required maxLength={120} placeholder=" " value={name} onChange={(event) => setName(event.target.value)} />
                </FormField>
                </div>
                <PayrollTemplateGeneralFields value={configuration} onChange={setConfiguration} disabled={readOnly || busy}
                  initialPeople={source?.people ?? []} initialOptions={{ attendanceTemplates:source?.attendanceTemplates,people: source?.people ?? [], departments: source?.departments ?? [],
                    positions: source?.positions ?? [], jobTitles: source?.jobTitles ?? [], permissionGroups: source?.permissionGroups ?? [] }} />
              </div>
            </section>
          )}
          <fieldset ref={columnFields} className={`${styles.fields}${readOnly ? ` ${styles.readOnlyColumns}` : ""}`} disabled={readOnly}>
          <section className={styles.panel} aria-labelledby="payroll-columns">
            <header className={`${styles.header} ${styles.editorSection}`}>
              {demo ? <h1 id="payroll-columns">Tính thử mẫu bảng lương</h1> : <h2 id="payroll-columns"><button type="button" aria-expanded={columnsOpen} aria-controls="payroll-column-fields" onClick={() => setColumnsOpen(!columnsOpen)}><CaretDown size={15} />Cấu hình danh sách cột</button></h2>}
            </header>
            <div id="payroll-column-fields" className={styles.columnEditor} hidden={!columnsOpen}>
            <ResponsiveTable label="Các cột mẫu lương">
              <table className={styles.columns}>
                <thead><tr><th>Cột</th><th>Giá trị cột *</th><th>Tiêu đề cột *</th><th>Từ khóa cột *</th><th>Cách tính (công thức/hằng số)</th><th>Giá trị của hàng tổng hợp khi tách dòng</th><th>Kiểu giá trị</th><th>Phiếu lương</th><th>Lương tổng hợp</th><th>Giá trị tổng hợp</th><th>Mô tả</th>{!readOnly && <th><span className={styles.hidden}>Thao tác</span></th>}</tr></thead>
                <tbody>
                  {columns.map((column, index) => (
                    <tr key={column.id}>
                      <th scope="row"><FormInput aria-label={`Cột ${index + 1}`} disabled value={(index >= 26 ? "A" : "") + String.fromCharCode(65 + index % 26)} /></th>
                      <td><FormSelect ariaLabel={`Giá trị cột ${index + 1}`} menuLabel="Giá trị cột" placeholder="Chọn giá trị của cột" floating
                        defaultValue={column.source === "import" && !column.key && !column.label ? "" : column.source === "system" ? `system:${column.value}` : column.source}
                        options={sourceOptions} onValueChange={(value) => {
                          const [source, variable] = value.split(":");
                          if (source === column.source && (source !== "system" || variable === column.value)) return;
                          updateColumn(column.id, { source: source as PayrollColumn["source"], value: variable, inputType: undefined,
                            ...(variable === pieceworkAmountKey && { aggregate: "sum", aggregateFormula: undefined }),
                            ...(variable === dependentCountKey && { aggregate: "last", aggregateFormula: undefined }) });
                        }} />
                      </td>
                      <td><FormInput aria-label={`Tiêu đề cột ${index + 1}`} required maxLength={100} placeholder="Tiêu đề cột" value={column.label} onChange={(event) => updateColumn(column.id, { label: event.target.value })} /></td>
                      <td><FormInput aria-label={`Từ khóa cột ${index + 1}`} required maxLength={40} placeholder="NHẬP TỪ KHÓA" pattern="[A-Za-z][A-Za-z0-9_]{0,39}" value={column.key} onChange={(event) => updateColumn(column.id, { key: event.target.value })} /></td>
                      <td>
                        <FormInput aria-label={`Cách tính cột ${index + 1}`} disabled={column.source === "system" || column.source === "import"}
                          required maxLength={500} inputMode={column.source === "constant" ? "decimal" : "text"}
                          value={column.source === "system" ? "" : column.value ?? ""}
                          onChange={(event) => updateColumn(column.id, { value: event.target.value })} />
                      </td>
                      <td><FormSelect key={`${column.inputType}:${column.value === pieceworkAmountKey}`} ariaLabel={`Tổng hợp cột ${index + 1}`} menuLabel="Tổng hợp dòng" placeholder="Chọn cách tổng hợp" floating
                        disabled={column.inputType === "text" || column.value === pieceworkAmountKey} value={column.aggregateMode ?? (column.aggregateFormula ? "formula" : column.aggregate)} options={aggregateOptions}
                        onValueChange={(aggregate) => {
                          clearResult(); setColumns(current => current.map(row => row.id !== column.id ? row : aggregate === "formula"
                            ? { ...row, aggregateMode: "formula", aggregateFormula: row.aggregateFormula ?? "" }
                            : { ...row, aggregateMode: undefined, aggregate: aggregate as PayrollColumn["aggregate"], aggregateFormula: undefined }));
                        }} />
                        {(column.aggregateMode === "formula" || column.aggregateFormula) && <FormInput aria-label={`Công thức tổng hợp cột ${index + 1}`} placeholder="Công thức tổng hợp" required
                          maxLength={500} value={column.aggregateFormula ?? ""} onChange={(event) => updateColumn(column.id, { aggregateFormula: event.target.value })} />}
                      </td>
                      <td><FormSelect ariaLabel={`Kiểu nhập cột ${index + 1}`} menuLabel="Kiểu giá trị" placeholder="Số hoặc chữ" disabled={column.source !== "import"}
                        value={column.inputType ?? "number"} options={[{ value: "number", label: "Dạng số" }, { value: "text", label: "Dạng chữ" }]} floating
                        onValueChange={(value) => {
                          clearResult(); setColumns(current => current.map(row => row.id !== column.id ? row : value === "text"
                            ? { ...row, inputType: "text", aggregate: "last", aggregateMode: undefined, aggregateFormula: undefined }
                            : { ...row, inputType: undefined }));
                        }} /></td>
                      <td><FormSelect ariaLabel={`Hiện cột ${index + 1} trên phiếu lương`} menuLabel="Phiếu lương" placeholder="Chọn…" floating
                        value={column.showOnPayslip ? "show" : "hide"} options={[{ value: "show", label: "Hiện" }, { value: "hide", label: "Ẩn" }]}
                        onValueChange={value => updateColumn(column.id, { showOnPayslip: value === "show" })} /></td>
                      <td><FormSelect ariaLabel={`Hiện cột ${index + 1} trên lương tổng hợp`} menuLabel="Lương tổng hợp" placeholder="Chọn một" floating
                        disabled={column.inputType === "text"} value={column.showInSummary === false ? "hide" : "show"}
                        options={[{ value: "hide", label: "Ẩn" }, { value: "show", label: "Hiện" }]}
                        onValueChange={value => updateColumn(column.id, { showInSummary: value === "show" })} /></td>
                      <td><FormSelect ariaLabel={`Giá trị tổng hợp cột ${index + 1}`} menuLabel="Giá trị tổng hợp" placeholder="Chọn…" floating
                        disabled={column.inputType === "text"} value={column.summaryAggregate ?? "sum"}
                        options={payrollAggregates.filter(({ value }) => value !== "last")}
                        onValueChange={value => updateColumn(column.id, { summaryAggregate: value as PayrollColumn["summaryAggregate"] })} /></td>
                      <td><FormInput aria-label={`Mô tả cột ${index + 1}`} maxLength={1000} placeholder="Nhập mô tả cho cột này" value={column.description ?? ""}
                        onChange={event => updateColumn(column.id, { description: event.currentTarget.value })} /></td>
                      {!readOnly && <td><Button variant="text" aria-label={`Xóa cột ${index + 1}`} disabled={columns.length === 1} onClick={() => { clearResult(); setColumns(columns.filter(({ id }) => id !== column.id)); }}><X size={16} aria-hidden="true" /></Button></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTable>
            {!readOnly && <div><Button className={styles.addColumn} aria-label="Thêm cột" onClick={addColumn} disabled={columns.length >= 50} icon={<Plus size={16} aria-hidden="true" />} /></div>}
            </div>
          </section>
          </fieldset>
          <section className={styles.panel} aria-labelledby="payroll-segments" hidden={!showPreview}>
            <fieldset className={styles.fields} disabled={!showPreview}>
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
            </fieldset>
          </section>
        </fieldset>
      </form>
      {!demo && !readOnly && (
        <footer className={styles.editorFooter}>
          <Button variant="primary" onClick={() => void mutate("save")} isLoading={pending === "save"} disabled={busy || Boolean(verification)}>CẬP NHẬT</Button>
          <Link className="secondary-button" href={payrollTemplatePath}>HỦY BỎ</Link>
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
