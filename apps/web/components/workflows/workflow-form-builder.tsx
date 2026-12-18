"use client";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { FormInput, ModalDialog } from "@/components/ui/primitives";
import { MagnifyingGlass, Plus, Trash, X } from "@/lib/icons";
import { emptyEmployeeField, employeeFieldCatalog, type EmployeeFieldDefinition, type EmployeeFieldType } from "@/lib/employee-fields";
import { WORKFLOW_FIELD_WIDTHS, workflowAlias, type WorkflowDefinition, type WorkflowField } from "@/lib/workflows";
import css from "./workflow.module.css";

// Trial's Form Builder palette, with its words. Formula, files, related objects, system lists and
// Autofill API come with WF-09.
export const WORKFLOW_PALETTE: { type: EmployeeFieldType; label: string; name: string }[] = [
  { type: "char", label: "KÝ TỰ", name: "Ký tự" },
  { type: "text", label: "VĂN BẢN", name: "Văn bản" },
  { type: "integer", label: "SỐ NGUYÊN", name: "Số nguyên" },
  { type: "real", label: "SỐ THỰC", name: "Số thực" },
  { type: "money", label: "TIỀN TỆ", name: "Tiền tệ" },
  { type: "date", label: "NGÀY", name: "Ngày" },
  { type: "time", label: "GIỜ", name: "Giờ" },
  { type: "options", label: "SELECT", name: "Select" },
  { type: "radio", label: "RADIO", name: "Radio" },
  { type: "checkbox", label: "CHECKLIST", name: "Checklist" },
  { type: "user", label: "NGƯỜI DÙNG", name: "Người dùng" },
  { type: "department", label: "PHÒNG BAN", name: "Phòng ban" },
  { type: "tableplus", label: "DANH SÁCH HÀNG", name: "Danh sách hàng" }
];
const CHILD_TYPES = WORKFLOW_PALETTE.filter((item) => item.type !== "tableplus" && !employeeFieldCatalog(item.type));
const DRAG_TYPE = "application/x-workflow-field";

function uniqueAlias(base: string, fields: WorkflowField[], except?: string) {
  const taken = new Set(fields.filter((field) => field.id !== except).map((field) => field.alias));
  let alias = base;
  for (let n = 2; taken.has(alias); n += 1) alias = `${base.slice(0, 46)}_${n}`;
  return alias;
}

function newField(type: EmployeeFieldType, fields: WorkflowField[]): WorkflowField {
  const palette = WORKFLOW_PALETTE.find((item) => item.type === type)!;
  const base = emptyEmployeeField(type);
  const children = type === "tableplus" ? [{ ...emptyEmployeeField("char"), id: crypto.randomUUID(), name: "Cột 1" }] : [];
  return { ...base, id: crypto.randomUUID(), name: palette.name, alias: uniqueAlias(workflowAlias(palette.name), fields), width: 100, children, options: employeeFieldCatalog(type) ? [{ value: crypto.randomUUID(), label: "Lựa chọn 1", description: "" }] : [] };
}

function Preview({ field }: { field: WorkflowField }) {
  if (field.type === "tableplus") return <div className={css.fieldPreview}>{field.children.map((child) => child.name).join(" | ") || "Chưa có cột"}</div>;
  if (employeeFieldCatalog(field.type)) return <div className={css.fieldPreview}>{field.options.map((option) => option.label).join(" / ")}</div>;
  return <div className={css.fieldPreview}>{field.placeholder || " "}</div>;
}

export function WorkflowFormBuilder({ form, onSave, onClose }: {
  form: WorkflowDefinition["form"];
  onSave: (form: WorkflowDefinition["form"]) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(form.name);
  const [alias, setAlias] = useState(form.alias);
  const [fields, setFields] = useState<WorkflowField[]>(form.fields);
  const [selected, setSelected] = useState<string | null>(form.fields[0]?.id ?? null);
  const [search, setSearch] = useState("");
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);
  const current = fields.find((field) => field.id === selected) ?? null;
  const update = (patch: Partial<WorkflowField>) => setFields((list) => list.map((field) => field.id === selected ? { ...field, ...patch } : field));
  const add = (type: EmployeeFieldType, before?: string) => setFields((list) => {
    const field = newField(type, list);
    setSelected(field.id);
    const index = before ? list.findIndex((item) => item.id === before) : -1;
    return index < 0 ? [...list, field] : [...list.slice(0, index), field, ...list.slice(index)];
  });
  const move = (id: string, before?: string) => setFields((list) => {
    const field = list.find((item) => item.id === id);
    if (!field || id === before) return list;
    const rest = list.filter((item) => item.id !== id);
    const index = before ? rest.findIndex((item) => item.id === before) : -1;
    return index < 0 ? [...rest, field] : [...rest.slice(0, index), field, ...rest.slice(index)];
  });
  const drop = (event: DragEvent, before?: string) => {
    event.preventDefault();
    event.stopPropagation();
    setOver(false);
    const data = event.dataTransfer.getData(DRAG_TYPE);
    if (data.startsWith("new:")) add(data.slice(4) as EmployeeFieldType, before);
    else if (data.startsWith("move:")) move(data.slice(5), before);
  };
  const save = () => {
    const seen = new Set<string>();
    for (const field of fields) {
      if (!field.name.trim()) { setSelected(field.id); setError("Nhập tên trường."); return; }
      if (!/^[a-z][a-z0-9_]{0,49}$/.test(field.alias)) { setSelected(field.id); setError(`Từ khóa hiển thị của ${field.name} chỉ gồm chữ thường không dấu, số và dấu gạch dưới.`); return; }
      if (seen.has(field.alias)) { setSelected(field.id); setError(`Từ khóa {${field.alias}} bị trùng.`); return; }
      seen.add(field.alias);
      if (employeeFieldCatalog(field.type) && (!field.options.length || field.options.some((option) => !option.label.trim()))) { setSelected(field.id); setError(`Nhập đủ lựa chọn của ${field.name}.`); return; }
      if (field.type === "tableplus" && (!field.children.length || field.children.some((child) => !child.name.trim()))) { setSelected(field.id); setError(`Nhập tên các cột của ${field.name}.`); return; }
    }
    if (alias && !/^[a-z][a-z0-9_]{0,49}$/.test(alias)) { setError("Form alias chỉ gồm chữ thường không dấu, số và dấu gạch dưới."); return; }
    onSave({ name: name.trim(), alias, fields: fields.map((field, index) => ({ ...field, name: field.name.trim(), sortOrder: index })) });
  };
  const visible = WORKFLOW_PALETTE.filter((item) => item.label.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")));
  return <ModalDialog ref={dialog} title="Cấu hình trường dữ liệu" className={css.builder} onCloseRequest={onClose} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className={css.builderBody}>
      <div className={css.palette}>
        <label className={css.field}><span className="sr-only">Tìm loại trường</span><FormInput type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm loại trường" aria-label="Tìm loại trường" /></label>
        {visible.map((item) => <button key={item.type} type="button" draggable onDragStart={(event) => event.dataTransfer.setData(DRAG_TYPE, `new:${item.type}`)} onClick={() => add(item.type)} aria-label={`Thêm trường ${item.label}`}><Plus size={14} />{item.label}</button>)}
        {!visible.length && <p className={css.muted}><MagnifyingGlass size={14} /> Không có loại trường phù hợp.</p>}
      </div>
      <div className={css.builderCanvas}>
        <div className={css.builderHead}>
          <label className={css.field}><span>Tên form</span><FormInput value={name} maxLength={200} onChange={(event) => setName(event.target.value)} /></label>
          <label className={css.field}><span>Form alias</span><FormInput value={alias} maxLength={50} onChange={(event) => setAlias(event.target.value)} placeholder="vd: de_xuat" /></label>
        </div>
        <div className={css.formGrid} data-over={over} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(event) => drop(event)} aria-label="Các trường của form">
          {fields.map((field) => <div key={field.id} className={css.formField} style={{ width: `${field.width}%` }} aria-selected={field.id === selected}
            draggable onDragStart={(event) => event.dataTransfer.setData(DRAG_TYPE, `move:${field.id}`)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => drop(event, field.id)}>
            <div role="button" tabIndex={0} onClick={() => setSelected(field.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelected(field.id); } }} aria-label={`Chọn trường ${field.name}`}>
              <span>{field.name}{field.required && <b className={css.muted}> *</b>} <small>{`{${field.alias}}`}</small></span>
              <Preview field={field} />
            </div>
          </div>)}
          {!fields.length && <p className={css.placeholder}>Kéo thả hoặc bấm loại trường bên trái để thêm vào form.</p>}
        </div>
      </div>
      <div className={css.properties}>
        {current ? <FieldProperties key={current.id} field={current} fields={fields} onChange={update} onRemove={() => { setFields((list) => list.filter((field) => field.id !== current.id)); setSelected(null); }} /> : <p className={css.muted}>Chọn một trường để cấu hình.</p>}
      </div>
    </div>
    {error && <p className={css.error} role="alert">{error}</p>}
    <footer className={css.dialogFooter}>
      <button className="secondary-button" type="button" onClick={onClose}>HỦY BỎ</button>
      <button className="primary-button" type="button" onClick={save}>LƯU FORM</button>
    </footer>
  </ModalDialog>;
}

function FieldProperties({ field, fields, onChange, onRemove }: { field: WorkflowField; fields: WorkflowField[]; onChange: (patch: Partial<WorkflowField>) => void; onRemove: () => void }) {
  const palette = WORKFLOW_PALETTE.find((item) => item.type === field.type || (field.type === "users" && item.type === "user"));
  const rename = (name: string) => {
    const generated = uniqueAlias(workflowAlias(field.name), fields, field.id);
    onChange(field.alias === generated || !field.alias ? { name, alias: uniqueAlias(workflowAlias(name), fields, field.id) } : { name });
  };
  const setChild = (index: number, patch: Partial<EmployeeFieldDefinition>) => onChange({ children: field.children.map((child, i) => i === index ? { ...child, ...patch } : child) });
  return <>
    <h3>{palette?.label ?? field.type}</h3>
    <label className={css.field}><span>Tên trường <b>*</b></span><FormInput value={field.name} maxLength={200} onChange={(event) => rename(event.target.value)} /></label>
    <FormCheckbox label="Bắt buộc nhập" checked={field.required} onChange={(event) => onChange({ required: event.target.checked })} />
    {(field.type === "user" || field.type === "users") && <FormCheckbox label="Chọn nhiều" checked={field.type === "users"} onChange={(event) => onChange({ type: event.target.checked ? "users" : "user", multiple: false })} />}
    {field.type !== "tableplus" && !employeeFieldCatalog(field.type) && <label className={css.field}><span>Placeholder</span><FormInput value={field.placeholder} maxLength={200} onChange={(event) => onChange({ placeholder: event.target.value })} /></label>}
    <div className={css.field}><span>Chiều rộng</span><FormSelect ariaLabel="Chiều rộng" menuLabel="Chiều rộng" placeholder="Chiều rộng" value={String(field.width)} onValueChange={(value) => onChange({ width: Number(value) as WorkflowField["width"] })} options={WORKFLOW_FIELD_WIDTHS.map((width) => ({ value: String(width), label: `${width}%` }))} /></div>
    <label className={css.field}><span>Từ khóa hiển thị <b>*</b></span><FormInput value={field.alias} maxLength={50} onChange={(event) => onChange({ alias: event.target.value.trim() })} /></label>
    <label className={css.field}><span>Gợi ý</span><FormInput value={field.hint} maxLength={1000} onChange={(event) => onChange({ hint: event.target.value })} /></label>
    {employeeFieldCatalog(field.type) && <div className={css.field}><span>Lựa chọn</span>
      {field.options.map((option, index) => <div className={css.optionRow} key={option.value}>
        <FormInput aria-label={`Lựa chọn ${index + 1}`} value={option.label} maxLength={200} onChange={(event) => onChange({ options: field.options.map((row, i) => i === index ? { ...row, label: event.target.value } : row) })} />
        <span />
        <button className="icon-button" type="button" aria-label={`Xóa lựa chọn ${index + 1}`} disabled={field.options.length < 2} onClick={() => onChange({ options: field.options.filter((_, i) => i !== index) })}><X size={14} /></button>
      </div>)}
      <button className="secondary-button" type="button" onClick={() => onChange({ options: [...field.options, { value: crypto.randomUUID(), label: `Lựa chọn ${field.options.length + 1}`, description: "" }] })}><Plus size={14} /> Thêm lựa chọn</button>
    </div>}
    {field.type === "tableplus" && <div className={css.field}><span>Các cột</span>
      {field.children.map((child, index) => <div className={css.childRow} key={child.id}>
        <FormInput aria-label={`Tên cột ${index + 1}`} value={child.name} maxLength={200} onChange={(event) => setChild(index, { name: event.target.value })} />
        <FormSelect ariaLabel={`Kiểu cột ${index + 1}`} menuLabel="Kiểu cột" placeholder="Kiểu cột" value={child.type} onValueChange={(type) => setChild(index, { ...emptyEmployeeField(type as EmployeeFieldType), id: child.id, name: child.name, options: employeeFieldCatalog(type as EmployeeFieldType) ? [{ value: crypto.randomUUID(), label: "Lựa chọn 1", description: "" }] : [] })} options={CHILD_TYPES.map((item) => ({ value: item.type, label: item.label }))} />
        <button className="icon-button" type="button" aria-label={`Xóa cột ${index + 1}`} disabled={field.children.length < 2} onClick={() => onChange({ children: field.children.filter((_, i) => i !== index) })}><X size={14} /></button>
      </div>)}
      {field.children.length < 30 && <button className="secondary-button" type="button" onClick={() => onChange({ children: [...field.children, { ...emptyEmployeeField("char"), id: crypto.randomUUID(), name: `Cột ${field.children.length + 1}` }] })}><Plus size={14} /> Thêm cột</button>}
      <small className={css.muted}>Số thứ tự hàng: {`{${field.alias}.ord}`}</small>
    </div>}
    <button className="secondary-button" type="button" onClick={onRemove}><Trash size={14} /> Xóa trường</button>
  </>;
}
