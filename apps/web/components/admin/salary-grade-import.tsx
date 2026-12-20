"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, FormInput, IconButton, ModalDialog } from "@/components/ui/primitives";
import { CaretDown, FileText, PlusCircle, UploadSimple, X } from "@/lib/icons";
import { importGrades } from "@/lib/personnel-grade-actions";
import { gradeFields, gradeMappingError, initialGradeMapping, mandatoryGradeFields, type GradeMapping } from "@/lib/salary-grade-mapping";
import { gradeBase } from "./salary-grade-toolbar";
import css from "./salary-grade-io.module.css";

const fieldChoices = gradeFields.map(([value, label]) => ({ value, label: label + (mandatoryGradeFields.has(value) ? " *" : "") }));
const columns = Array.from({length: 104}, (_, i) => ({
  label: (i < 26 ? "" : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + i % 26)
}));

export function GradeImportForm() {
  const router = useRouter();
  const [rows, setRows] = useState(initialGradeMapping);
  const next = useRef(rows.length);
  const [file, setFile] = useState<File>();
  const upload = useRef<HTMLInputElement>(null);
  const alert = useRef<HTMLDialogElement>(null);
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
    if (!file) return warn("Chưa đính kèm file import");
    if (!/\.xlsx$/i.test(file.name) || !file.size || file.size > 5242880) return warn("Hãy chọn tệp .xlsx có dữ liệu và dung lượng tối đa 5 MB.");
    const error = gradeMappingError(rows);
    if (error) return warn(error);
    const body = new FormData(event.currentTarget);
    if (!body.get("startRow")) body.set("startRow", "2");
    if (!body.get("endRow")) body.delete("endRow");
    body.set("mapping", JSON.stringify(Object.fromEntries(rows.map(row => [row.field, row.column]))));
    body.set("file", file);
    start(async () => {
      try {
        const result = await importGrades(body);
        if (result.ok) router.push(`/admin/settings/salary-grades/importdetail?ID=${encodeURIComponent(result.data)}`);
        else warn(result.error);
      } catch {
        warn("Chưa xác nhận được kết quả. Vui lòng xem lịch sử import trước khi thử lại.");
      }
    });
  }

  return <form className={css.form} onSubmit={submit} aria-busy={busy}>
    <p>Mỗi dòng trong file là một bậc. Các cột thông tin ngạch lặp lại ở mọi dòng của cùng một ngạch. Xuất ra một file mẫu trước rồi sửa trên đó là nhanh nhất. Mã ngạch đã tồn tại sẽ được bỏ qua.</p>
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
    <details open className={css.mapping}>
      <summary><CaretDown size={15}/>Thông tin hàng, cột</summary>
      <div className={css.limits}>
        {["Từ hàng", "Đến hàng"].map((label, index) => <label key={label}><span>{label}</span>
          <FormInput type="number" placeholder=" " min={1} max={1048576} defaultValue={index ? "" : "2"} disabled={busy}
            name={index ? "endRow" : "startRow"} aria-label={label}/></label>)}
      </div>
      <div className={css.pair}><span>Trường <b>*</b></span><span>Cột <b>*</b></span></div>
      {rows.map(({key, field, column}, index) => <div key={key} className={css.pair}>
        <div className={css.field}>
          <FormSelect floating creatable registeredOnly disabled={busy} options={fieldChoices} menuLabel="Trường dữ liệu"
            ariaLabel={"Trường dòng " + (index + 1)} placeholder="Chọn trường" value={field}
            className={mandatoryGradeFields.has(field) ? css.mandatory : undefined}
            onValueChange={value => change(key, {field: value})}/>
          {field && <IconButton label={"Bỏ chọn trường dòng " + (index + 1)} disabled={busy}
            onClick={() => change(key, {field: ""})}><X size={14}/></IconButton>}
        </div>
        <div className={css.field}>
          <FormSelect floating creatable registeredOnly disabled={busy} options={columns} menuLabel="Cột Excel"
            ariaLabel={"Cột dòng " + (index + 1)} placeholder="Chọn cột" value={column}
            onValueChange={value => change(key, {column: value})}/>
          {column && <IconButton label={"Bỏ chọn cột dòng " + (index + 1)} disabled={busy}
            onClick={() => change(key, {column: ""})}><X size={14}/></IconButton>}
        </div>
        <IconButton label={"Xóa dòng " + (index + 1)} disabled={busy}
          onClick={() => setRows(rows.filter(row => row.key !== key))}><X size={16}/></IconButton>
      </div>)}
      <IconButton label="Thêm dòng" disabled={busy || rows.length >= gradeFields.length} onClick={() => {
        const missing = initialGradeMapping().find(item => !rows.some(row => row.field === item.field));
        if (missing) setRows([...rows, { key: next.current++, field: missing.field,
          column: rows.some(row => row.column === missing.column) ? "" : missing.column }]);
      }}><PlusCircle size={20}/></IconButton>
    </details>
    <footer className={css.footer}>
      <Button type="submit" variant="primary" isLoading={busy}>Cập nhật</Button>
      <Button onClick={() => router.push(gradeBase)} disabled={busy}>Hủy bỏ</Button>
    </footer>
    <ModalDialog title="Thông báo" ref={alert} className={css.alert} onCloseRequest={() => alert.current?.close()}>
      <p>{message}</p>
      <Button variant="primary" onClick={() => alert.current?.close()}>Đồng ý</Button>
    </ModalDialog>
  </form>;
}
