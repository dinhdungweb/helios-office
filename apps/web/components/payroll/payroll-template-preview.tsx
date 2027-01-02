"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, FormInput, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { CaretDown, Plus, Refresh, X } from "@/lib/icons";
import {
  payrollAggregates, payrollPersonKeywords, payrollProfileSystems, payrollSystemInputs, payrollSystemLabel, payrollSystems, payrollTaxKeywords, payrollTemplatePath, payrollTimesheetSystems, pieceworkAmountKey,
  type PayrollColumn, type PayrollPreview, type PayrollSegment, type PayrollTemplateDetail
} from "@/lib/payroll-template";
import {
  emptyColumn, savedColumns, savedDefaults, templateDraft, validateTemplateDraft, type DraftColumn, type DraftErrors, type PayrollTemplateDraft
} from "@/lib/payroll-template-draft";
import { getPayrollTemplateCodePolicy, previewPayrollAction, savePayrollTemplateAction } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-template-preview.module.css";
import { PayrollField, PayrollHelp, PayrollNotice } from "./payroll-form-parts";
import partStyles from "./payroll-form-parts.module.css";
import { PayrollFormulaField, PayrollFormulaHelp } from "./payroll-formula-field";
import { PayrollTemplateGeneralFields } from "./payroll-template-fields";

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

const keywordOption = ({ value, label }: { value: string; label: string }) => ({ value: `system:${value}`, label, description: value, searchTerms: [value] });
const sourceOptions = [
  { value: "import", label: "Lấy dữ liệu từ Import", triggerLabel: "Import", searchTerms: ["Import"], sectionLabel: "Từ khóa hệ thống", accent: true },
  { value: "formula", label: "Công thức", accent: true },
  ...payrollSystems.filter(({ value }) => value === pieceworkAmountKey).map((row) => ({ ...keywordOption(row), accent: true })),
  ...payrollTaxKeywords.map((row) => ({ ...keywordOption(row), value: `formula:${row.value}` })),
  ...[...payrollPersonKeywords, ...payrollProfileSystems].map((row, index) => ({ ...keywordOption(row), ...(!index && { sectionLabel: "Từ khóa hồ sơ nhân sự" }) })),
  ...payrollTimesheetSystems.map((row, index) => ({ ...keywordOption(row), ...(!index && { sectionLabel: "Từ khóa bảng chấm công" }) }))
];
const taxKeyword = (column: { source?: string; key: string }) => column.source === "formula" ? payrollTaxKeywords.find(({ value }) => value === column.key.trim().toUpperCase()) : undefined;
const constantOption = { value: "constant", label: "Hằng số", accent: true };
const aggregateOptions = [...payrollAggregates, { value: "formula", label: "Công thức" }];
const emptySegment: DraftSegment = { id: 1, systemValues: {}, importedValues: {} };

function displayNumber(value: string) {
  const [whole, fraction] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return fraction === undefined ? grouped : `${grouped},${fraction}`;
}

export function PayrollTemplatePreview({ mode, template: source, copy = false, codePolicy }: {
  mode: "preview" | "template"; template?: PayrollTemplateDetail; copy?: boolean; codePolicy?: { allowManual: boolean; pattern: string; suggestion: string | null };
}) {
  // "Nhân bản" fills a new form from the source and saves nothing until CẬP NHẬT.
  const template = copy ? undefined : source;
  const router = useRouter();
  const demo = mode === "preview";
  const snapshot = source?.snapshot;
  const readOnly = Boolean(template && template.currentVersion !== snapshot?.number);
  const [name, setName] = useState(snapshot?.name ?? "");
  const [payrolls, setPayrolls] = useState<{ keyword: string; name: string }[]>([]);
  const [active, setActive] = useState(!template?.archivedAt);
  const allowManualCode = codePolicy?.allowManual ?? true;
  const [suggestion, setSuggestion] = useState(codePolicy?.suggestion ?? "");
  const [code, setCode] = useState(template?.code ?? suggestion);
  const [configuration, setConfiguration] = useState<PayrollTemplateDraft>(() => templateDraft(snapshot?.configuration, template?.code.toUpperCase()));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [alerts, setAlerts] = useState<string[]>([]);
  const showPreview = demo;
  const [metadataOpen, setMetadataOpen] = useState(true);
  const [columnsOpen, setColumnsOpen] = useState(true);
  const [columns, setColumns] = useState<DraftColumn[]>(() => snapshot
    ? snapshot.columns.map((column, index) => ({ ...column, showInSummary: column.showInSummary !== false, summaryAggregate: column.summaryAggregate ?? "sum", id: index + 1 })) : demo ? exampleColumns : [emptyColumn(1)]);
  const [segments, setSegments] = useState(demo ? exampleSegments : [emptySegment]);
  const [nextColumn, setNextColumn] = useState(columns.length + 1);
  const [nextSegment, setNextSegment] = useState(segments.length + 1);
  const [preview, setPreview] = useState<PayrollPreview | null>(null);
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const [pending, setPending] = useState<"preview" | "save" | null>(null);
  const [notice, setNotice] = useState("");
  const busy = pending !== null;

  const payloadColumns = savedColumns(columns);
  const systemInputs = payrollSystemInputs(payloadColumns);
  const formulaKeywords = (column: DraftColumn) => {
    const own = columns.filter(({ id, key }) => id !== column.id && key.trim()).map(({ key, label }) => ({ value: key.trim().toUpperCase(), label: label || "Cột trong bảng lương" }));
    const taken = new Set([...own.map(({ value }) => value), column.key.trim().toUpperCase()]);
    return [...own, ...[...payrollPersonKeywords, ...payrollSystems].filter(({ value }) => !taken.has(value))];
  };
  const cellError = (id: number, field: string) => errors[`${id}:${field}`] && <small className={partStyles.fieldError}>{errors[`${id}:${field}`]}</small>;
  const importedColumns = columns.filter((column) => column.source === "import");

  function clearResult() {
    setPreview(null);
    setError("");
  }

  function clearError(...keys: string[]) {
    setErrors((current) => keys.some((key) => current[key]) ? Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key))) : current);
  }

  function chooseSource(column: DraftColumn, selected: string) {
    const [source, variable] = selected.split(":") as [DraftColumn["source"], string | undefined];
    if (source === column.source && variable === (source === "system" ? column.value : taxKeyword(column)?.value)) return;
    const taxed = source === "formula" && Boolean(variable);
    const label = taxed ? payrollTaxKeywords.find(({ value }) => value === variable)?.label : payrollSystemLabel(variable);
    const text = payrollPersonKeywords.some(({ value }) => value === variable);
    // Titles filled in from the previous keyword go away with it; typed ones stay.
    const previous = column.source === "system" ? { value: column.value, label: payrollSystemLabel(column.value) } : taxKeyword(column);
    clearError(`${column.id}:source`, `${column.id}:label`, `${column.id}:key`, `${column.id}:value`);
    updateColumn(column.id, { source, value: source === "formula" ? !column.source || column.source === "formula" ? column.value : undefined : variable, inputType: text ? "text" : column.source || source === "system" ? undefined : column.inputType, aggregate: variable === pieceworkAmountKey ? "sum" : column.source && !text ? column.aggregate : "last",
      ...((variable === pieceworkAmountKey || text) && { aggregateMode: undefined, aggregateFormula: undefined }), showOnPayslip: column.showOnPayslip ?? true,
      label: label ?? (column.label === previous?.label ? "" : column.label), key: variable ?? (column.key === previous?.value ? "" : column.key) });
  }

  async function renewCode() {
    const result = await getPayrollTemplateCodePolicy().catch(() => null);
    if (!result?.ok || !result.data.suggestion) { setAlerts([result && !result.ok ? result.error : "Không tạo được mã tự sinh. Hãy nhập mã loại bảng lương."]); return; }
    setSuggestion(result.data.suggestion);
    setCode(result.data.suggestion);
    clearError("code");
  }

  function updateColumn(id: number, patch: Partial<DraftColumn>) {
    clearResult();
    setColumns((current) => current.map((column) => column.id === id ? { ...column, ...patch } : column));
  }

  function addColumn() {
    clearResult();
    setColumns([...columns, emptyColumn(nextColumn)]);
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

  async function save() {
    if (demo || readOnly || busy || verification) return;
    const found = validateTemplateDraft({ code, codeRequired: !template && allowManualCode, name, configuration, columns });
    setErrors(found);
    if (Object.keys(found).length) {
      setMetadataOpen(true);
      setColumnsOpen(true);
      setAlerts([...new Set(Object.values(found))]);
      return;
    }
    setPending("save");
    setNotice("");
    setError("");
    try {
      const result = await savePayrollTemplateAction({ name: name.trim(), columns: payloadColumns, configuration: savedDefaults(configuration) },
        template ? { id: template.id, expectedVersion: template.currentVersion, active } : { code: allowManualCode && code.trim() !== suggestion ? code.trim() || undefined : undefined });
      if (!result.ok) {
        setVerification(result.verification ?? null);
        if (result.verification) { setError(result.error); return; }
        const [, key, reason] = /^Cột ([A-Z0-9_]+): (.+)$/.exec(result.error) ?? [];
        const column = columns.find((row) => key && row.key.trim().toUpperCase() === key);
        setErrors(column ? { [`${column.id}:value`]: reason } : result.error.startsWith("Mã loại bảng lương") ? { code: result.error } : {});
        setAlerts([result.error]);
        return;
      }
      setNotice(`Đã lưu phiên bản ${result.data.currentVersion}.`);
      router.replace(`${payrollTemplatePath}?id=${result.data.id}`);
    } catch {
      setAlerts(["Không cập nhật được mẫu bảng lương. Vui lòng thử lại sau."]);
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
          </ToolbarActions>
        )}
      </header>}
      <form noValidate={!demo} onSubmit={demo ? calculate : (event) => event.preventDefault()} className={styles.editorCanvas} onInvalidCapture={() => { setMetadataOpen(true); setColumnsOpen(true); }}>
        <fieldset className={styles.fields} disabled={busy || Boolean(verification)}>
          {!demo && (
            <section className={styles.panel} aria-labelledby="payroll-metadata">
              <header className={`${styles.header} ${styles.editorSection}`}><h2 id="payroll-metadata"><button type="button" aria-expanded={metadataOpen} aria-controls="payroll-metadata-fields" onClick={() => setMetadataOpen(!metadataOpen)}><CaretDown size={15} />Thông tin chung</button></h2>
                {template && !readOnly && <details className={styles.formOptions}><summary aria-label="Thao tác mẫu bảng lương">⋯</summary><nav>
                  <Link href={payrollTemplatePath}>Danh sách loại bảng lương</Link>
                  <FormSelect ariaLabel="Phiên bản mẫu" menuLabel="Phiên bản mẫu" placeholder="Chọn phiên bản" floating value={String(snapshot?.number)}
                    options={template.versions.map(({ number }) => ({ value: String(number), label: `Phiên bản ${number}` }))}
                    onValueChange={number => router.push(`${payrollTemplatePath}?id=${template.id}&version=${number}`)} />
                </nav></details>}
              </header>
              {readOnly && <p>Đang xem phiên bản cũ.</p>}
              <div id="payroll-metadata-fields" className={styles.metadata} hidden={!metadataOpen}>
                <div className={styles.metadataRow}>
                <PayrollField label="Mã loại bảng lương" required empty={!code} error={errors.code} help={codePolicy && `Cấu trúc mã: ${codePolicy.pattern}`}>
                  <div className={template ? undefined : styles.codeField}>
                    <FormInput aria-label="Mã loại bảng lương" readOnly={Boolean(template) || !allowManualCode} maxLength={40}
                      placeholder="Mã loại bảng lương" value={code} onChange={(event) => { setCode(event.target.value); clearError("code"); }} />
                    {!template && <button type="button" aria-label="Tạo lại mã" title="Tạo lại mã" onClick={() => void renewCode()}><Refresh size={15} /></button>}
                  </div>
                </PayrollField>
                <PayrollField label="Tên bảng lương" required empty={!name} error={errors.name}>
                  <FormInput aria-label="Tên bảng lương" aria-required readOnly={readOnly} maxLength={120} placeholder="Tên bảng lương" value={name}
                    onChange={(event) => { setName(event.target.value); clearError("name"); }} />
                </PayrollField>
                </div>
                <PayrollTemplateGeneralFields onPayrolls={setPayrolls} value={configuration} errors={errors} onChange={(next) => {
                  setConfiguration(next);
                  clearError(...(["keyword", "departmentIds", "positionIds", "viewerRules"] as const).filter((key) => next[key] !== configuration[key])
                    .flatMap((key) => key === "viewerRules" ? next.viewerRules.map((_, index) => `viewer:${index}`) : [{ keyword: "keyword", departmentIds: "departments", positionIds: "positions" }[key]]));
                }} disabled={readOnly || busy}
                  status={template && { active, onChange: setActive }}
                  initialPeople={source?.people ?? []} initialOptions={{ attendanceTemplates:source?.attendanceTemplates,people: source?.people ?? [], departments: source?.departments ?? [],
                    positions: source?.positions ?? [], jobTitles: source?.jobTitles ?? [], permissionGroups: source?.permissionGroups ?? [] }} />
              </div>
            </section>
          )}
          <fieldset className={`${styles.fields}${readOnly ? ` ${styles.readOnlyColumns}` : ""}`} disabled={readOnly}>
          <section className={styles.panel} aria-labelledby="payroll-columns">
            <header className={`${styles.header} ${styles.editorSection}`}>
              {demo ? <h1 id="payroll-columns">Tính thử mẫu bảng lương</h1> : <h2 id="payroll-columns"><button type="button" aria-expanded={columnsOpen} aria-controls="payroll-column-fields" onClick={() => setColumnsOpen(!columnsOpen)}><CaretDown size={15} />Cấu hình danh sách cột</button></h2>}
            </header>
            <div id="payroll-column-fields" className={styles.columnEditor} hidden={!columnsOpen}>
            <ResponsiveTable label="Các cột mẫu lương">
              <table className={styles.columns}>
                <thead><tr><th>Cột</th>{["Giá trị cột", "Tiêu đề cột", "Từ khóa cột"].map((title) => <th key={title}>{title} <em className={styles.required}>*</em></th>)}<th><span className={styles.columnHead}>Cách tính (công thức/hằng số) <em className={styles.required}>*</em><PayrollHelp label="Cách tính" wide><PayrollFormulaHelp /></PayrollHelp></span></th><th>Giá trị của hàng tổng hợp khi tách dòng</th><th>Kiểu giá trị</th><th>Phiếu lương</th><th>Lương tổng hợp</th><th><span className={styles.columnHead}>Giá trị tổng hợp<PayrollHelp label="Giá trị tổng hợp"><span>Giá trị tổng hợp: Là từ khóa có thể lấy được sang bảng lương liên kết.</span><span>Ví dụ: Trong bảng lương chính nhân sự sẽ có 1 cột tổng doanh thu của phòng và cột đó sẽ được tính từ 1 bảng lương khác liên kết sang</span></PayrollHelp></span></th><th>Mô tả</th>{!readOnly && <th><span className={styles.hidden}>Thao tác</span></th>}</tr></thead>
                <tbody>
                  {columns.map((column, index) => (
                    <tr key={column.id}>
                      <th scope="row"><FormInput aria-label={`Cột ${index + 1}`} disabled value={(index >= 26 ? "A" : "") + String.fromCharCode(65 + index % 26)} /></th>
                      <td><FormSelect ariaLabel={`Giá trị cột ${index + 1}`} menuLabel="Giá trị cột" placeholder="Chọn giá trị của cột" floating clearable creatable registeredOnly
                        value={column.source === "system" ? `system:${column.value}` : taxKeyword(column) ? `formula:${taxKeyword(column)!.value}` : column.source}
                        options={column.source === "constant" ? [...sourceOptions.slice(0, 3), constantOption, ...sourceOptions.slice(3)] : sourceOptions}
                        onValueChange={(value) => chooseSource(column, value)} />{cellError(column.id, "source")}
                      </td>
                      <td><FormInput aria-label={`Tiêu đề cột ${index + 1}`} required maxLength={100} placeholder="Tiêu đề cột" value={column.label} onChange={(event) => { clearError(`${column.id}:label`); updateColumn(column.id, { label: event.target.value }); }} />{cellError(column.id, "label")}</td>
                      <td><FormInput aria-label={`Từ khóa cột ${index + 1}`} required maxLength={40} placeholder="NHẬP TỪ KHÓA" pattern="[A-Za-z][A-Za-z0-9_]{0,39}" value={column.key} onChange={(event) => { clearError(`${column.id}:key`); updateColumn(column.id, { key: event.target.value.toUpperCase() }); }} />{cellError(column.id, "key")}</td>
                      <td>
                        {column.source === "constant" ? <FormInput aria-label={`Cách tính cột ${index + 1}`} required maxLength={40} inputMode="decimal" value={column.value ?? ""}
                          onChange={(event) => { clearError(`${column.id}:value`); updateColumn(column.id, { value: event.target.value }); }} />
                          : <PayrollFormulaField label={`Cách tính cột ${index + 1}`} disabled={readOnly || Boolean(column.source && column.source !== "formula")} required={demo}
                            value={!column.source || column.source === "formula" ? column.value ?? "" : ""} keywords={formulaKeywords(column)} payrolls={payrolls} invalid={Boolean(errors[`${column.id}:value`])}
                            onChange={(value) => { clearError(`${column.id}:value`); updateColumn(column.id, { value }); }} />}
                        {cellError(column.id, "value")}
                      </td>
                      <td><FormSelect key={`${column.inputType}:${column.value === pieceworkAmountKey}`} ariaLabel={`Tổng hợp cột ${index + 1}`} menuLabel="Tổng hợp dòng" placeholder="Chọn cách tính" floating clearable
                        disabled={column.inputType === "text" || column.value === pieceworkAmountKey} value={column.aggregateMode === "none" ? "" : column.aggregateMode ?? (column.aggregateFormula ? "formula" : column.source ? column.aggregate : "")} options={aggregateOptions}
                        onValueChange={(aggregate) => {
                          clearResult(); setColumns(current => current.map(row => row.id !== column.id ? row : aggregate === "formula"
                            ? { ...row, aggregateMode: "formula", aggregateFormula: row.aggregateFormula ?? "" }
                            : !aggregate ? { ...row, aggregateMode: "none", aggregate: "last", aggregateFormula: undefined }
                            : { ...row, aggregateMode: undefined, aggregate: aggregate as PayrollColumn["aggregate"], aggregateFormula: undefined }));
                        }} />
                        {(column.aggregateMode === "formula" || column.aggregateFormula) && <PayrollFormulaField label={`Công thức tổng hợp cột ${index + 1}`} placeholder="Công thức tổng hợp" required={demo} disabled={readOnly}
                          value={column.aggregateFormula ?? ""} keywords={formulaKeywords(column)} payrolls={payrolls}
                          onChange={(aggregateFormula) => { clearError(`${column.id}:aggregate`); updateColumn(column.id, { aggregateFormula }); }} />}
                        {cellError(column.id, "aggregate")}
                      </td>
                      <td><FormSelect ariaLabel={`Kiểu nhập cột ${index + 1}`} menuLabel="Kiểu giá trị" placeholder="Số hoặc chữ" disabled={column.source === "system" || column.source === "constant"} clearable
                        value={column.inputType ?? (column.source === "system" || column.source === "constant" ? "number" : "")} options={[{ value: "number", label: "Dạng số" }, { value: "text", label: "Dạng chữ" }]} floating
                        onValueChange={(value) => {
                          clearResult(); setColumns(current => current.map(row => row.id !== column.id ? row : value === "text"
                            ? { ...row, inputType: "text", aggregate: "last", aggregateMode: undefined, aggregateFormula: undefined }
                            : { ...row, inputType: value ? "number" : undefined }));
                        }} /></td>
                      <td><FormSelect ariaLabel={`Hiện cột ${index + 1} trên phiếu lương`} menuLabel="Phiếu lương" placeholder="Chọn ..." floating clearable
                        value={column.showOnPayslip === undefined ? "" : column.showOnPayslip ? "show" : "hide"} options={[{ value: "show", label: "Hiện" }, { value: "hide", label: "Ẩn" }]}
                        onValueChange={value => updateColumn(column.id, { showOnPayslip: value ? value === "show" : undefined })} /></td>
                      <td><FormSelect ariaLabel={`Hiện cột ${index + 1} trên lương tổng hợp`} menuLabel="Lương tổng hợp" placeholder="Chọn ..." floating clearable
                        disabled={column.inputType === "text"} value={column.showInSummary === undefined ? "" : column.showInSummary ? "show" : "hide"}
                        options={[{ value: "hide", label: "Ẩn" }, { value: "show", label: "Hiện" }]}
                        onValueChange={value => updateColumn(column.id, { showInSummary: value ? value === "show" : undefined })} /></td>
                      <td><FormSelect ariaLabel={`Giá trị tổng hợp cột ${index + 1}`} menuLabel="Giá trị tổng hợp" placeholder="Chọn..." floating clearable
                        disabled={column.inputType === "text"} value={column.summaryAggregate ?? ""}
                        options={payrollAggregates.filter(({ value }) => value !== "last")}
                        onValueChange={value => updateColumn(column.id, { summaryAggregate: value ? value as PayrollColumn["summaryAggregate"] : undefined })} /></td>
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
              <table className={styles.segments}>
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
          <Button variant="primary" onClick={() => void save()} isLoading={pending === "save"} disabled={busy || Boolean(verification)}>CẬP NHẬT</Button>
          <Link className="secondary-button" href={payrollTemplatePath}>HỦY BỎ</Link>
        </footer>
      )}
      {alerts.length > 0 && <PayrollNotice messages={alerts} onClose={() => setAlerts([])} />}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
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
