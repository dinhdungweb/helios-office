"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { GradeMappingInput } from "./salary-grade-mapping-input";
import { Button, FormInput, IconButton, ModalDialog } from "@/components/ui/primitives";
import { CaretDown, FileText, PlusCircle, UploadSimple, X } from "@/lib/icons";
import { importGrades } from "@/lib/personnel-grade-actions";
import { catalogImportMessage } from "@/lib/contract-catalog-import";
import type { importCatalog } from "@/lib/contract-catalog-transfer-actions";
import { gradeColumns, gradeFields, gradeMappingError, initialGradeMapping, mandatoryGradeFields, type GradeMapping, type ImportFields } from "@/lib/salary-grade-mapping";
import { gradeBase } from "./salary-grade-toolbar";
import css from "./salary-grade-io.module.css";

type ImportConfig = {
  previous: GradeMapping[];
  base: string; fields: ImportFields; required: ReadonlySet<string>; action: (body: FormData) => ReturnType<typeof importCatalog>;
};
export function GradeImportForm({ catalog }: { catalog?: ImportConfig }) {
  const router = useRouter();
  const { fields, required, base, action } = catalog ?? {
    fields: gradeFields, required: mandatoryGradeFields, base: gradeBase, action: importGrades
  };
  const fieldChoices = fields.map(([value, label]) => ({ value, label, required: required.has(value) }));
  const [rows, setRows] = useState<GradeMapping[]>(() =>
    catalog ? (catalog.previous.length ? catalog.previous : [{ key: 0, field: "", column: "" }]) : initialGradeMapping());
  const next = useRef(rows.length);
  const mapping = useRef<HTMLDetailsElement>(null);
  const [checkRows, setCheckRows] = useState(false);
  const [file, setFile] = useState<File>();
  const upload = useRef<HTMLInputElement>(null);
  const alert = useRef<HTMLDialogElement>(null);
  const detail = useRef<Route | null>(null);
  const [message, setMessage] = useState("");
  const [busy, start] = useTransition();

  function warn(text: string) {
    setMessage(text);
    alert.current?.showModal();
  }

  function change(key: number, patch: Partial<GradeMapping>) {
    setRows(entries => entries.map(entry => entry.key === key ? { ...entry, ...patch } : entry));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setCheckRows(true);
    if (rows.some(row => !row.field || !row.column)) {
      if (mapping.current) mapping.current.open = true;
      const form = event.currentTarget;
      requestAnimationFrame(() => form.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!file) return warn("Chưa đính kèm file import");
    if (!/\.xlsx$/i.test(file.name) || !file.size || file.size > 5242880) return warn("Hãy chọn tệp .xlsx có dữ liệu và dung lượng tối đa 5 MB.");
    const error = gradeMappingError(rows, fields, required);
    if (error) return warn(error);
    const body = new FormData(event.currentTarget);
    if (!body.get("startRow")) body.set("startRow", "2");
    if (!body.get("endRow")) body.delete("endRow");
    body.set("mapping", JSON.stringify(Object.fromEntries(rows.map(row => [row.field, row.column]))));
    body.set("file", file);
    start(async () => {
      try {
        const result = await action(body);
        if (!result.ok) return warn(result.error);
        const summary = result.data;
        const next = (base + "/importdetail?ID=" + encodeURIComponent(typeof summary === "string" ? summary : summary.id)) as Route;
        if (typeof summary === "string") router.push(next);
        else {
          detail.current = next;
          warn(catalogImportMessage(summary));
        }
      } catch {
        warn("Chưa xác nhận được kết quả. Vui lòng xem lịch sử import trước khi thử lại.");
      }
    });
  }

  const inputs = <>
    {catalog ? <p><strong>Chú ý:</strong> Chọn các trường dữ liệu tương ứng từ file excel bạn có để thực hiện import hàng loạt</p>
      : <p>Mỗi dòng trong file là một bậc. Các cột thông tin ngạch lặp lại ở mọi dòng của cùng một ngạch. Xuất ra một file mẫu trước rồi sửa trên đó là nhanh nhất. Mã ngạch đã tồn tại sẽ được bỏ qua.</p>}
    <input type="file" hidden ref={upload} accept=".xlsx" onChange={event => {
      const item = event.target.files?.[0];
      if (item) setFile(item);
      event.target.value = "";
    }}/>
    <div className={css.upload} onDragOver={event => event.preventDefault()} onDrop={event => {
      event.preventDefault();
      if (!busy && event.dataTransfer.files[0]) setFile(event.dataTransfer.files[0]);
    }}>
      <button type="button" disabled={busy} onClick={() => upload.current?.click()}>
        {file ? <><FileText size={18}/>{file.name}</> : <>Đính kèm file excel .xlsx<UploadSimple size={18}/></>}
      </button>
      {file && <IconButton disabled={busy} label="Gỡ tệp" onClick={() => setFile(undefined)}><X size={15}/></IconButton>}
    </div>
    <details ref={mapping} open className={css.mapping}>
      <summary><CaretDown size={15}/>Thông tin hàng, cột</summary>
      <div className={css.limits}>
        {["Từ hàng", "Đến hàng"].map((label, index) => <label key={label}><span>{label}</span>
          <FormInput type="number" placeholder=" " min={1} max={1048576} defaultValue={index ? "" : "2"} disabled={busy}
            name={index ? "endRow" : "startRow"} aria-label={label}/></label>)}
      </div>
      <div className={css.pair}><span>Trường <b>*</b></span><span>Cột <b>*</b></span></div>
      {rows.map(({key, field, column}, index) => <div key={key} className={css.pair}>
        <GradeMappingInput options={fieldChoices} placeholder="Trường dữ liệu" label={"Trường dòng " + (index + 1)}
          value={field} disabled={busy} onChange={value => change(key, {field: value})}
          error={checkRows && !field ? "Trường chưa nhập" : undefined}/>
        <GradeMappingInput options={gradeColumns} placeholder="Cột" label={"Cột dòng " + (index + 1)}
          value={column} disabled={busy} onChange={value => change(key, {column: value})}
          error={checkRows && !column ? "Cột chưa nhập" : undefined}/>
        <IconButton label={"Xóa dòng " + (index + 1)} disabled={busy}
          onClick={() => setRows(rows.filter(row => row.key !== key))}><X size={16}/></IconButton>
      </div>)}
      <IconButton label="Thêm dòng" disabled={busy} onClick={() => {
        setRows([...rows, { key: next.current++, field: "", column: "" }]);
        setCheckRows(false);
        requestAnimationFrame(() => mapping.current?.querySelector<HTMLInputElement>(
          '[aria-label="Trường dòng ' + (rows.length + 1) + '"]')?.focus());
      }}><PlusCircle size={20}/></IconButton>
    </details>
  </>;

  return <form className={css.form} onSubmit={submit} aria-busy={busy}>
    {catalog ? <div className={css.formBody}>{inputs}</div> : inputs}
    <footer className={css.footer}>
      <Button type="submit" variant="primary" isLoading={busy}>Cập nhật</Button>
      <Button onClick={() => router.push(base as Route)} disabled={busy}>Hủy bỏ</Button>
    </footer>
    <ModalDialog title="Thông báo" ref={alert} className={css.alert} onCloseRequest={() => alert.current?.close()}
      onClose={() => {
        if (detail.current) router.push(detail.current);
        detail.current = null;
      }}>
      <p>{message}</p>
    </ModalDialog>
  </form>;
}
