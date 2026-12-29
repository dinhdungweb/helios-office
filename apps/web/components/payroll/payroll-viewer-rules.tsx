"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FormSelect, useFloatingMenu } from "@/components/ui/form-controls";
import { FormInput } from "@/components/ui/primitives";
import { MagnifyingGlass, Plus, X } from "@/lib/icons";
import { getPayrollTemplateOptions } from "@/lib/payroll-template-actions";
import type { PayrollTemplateOptions, PayrollViewerSubject } from "@/lib/payroll-template";
import type { DraftErrors, PayrollViewerDraft } from "@/lib/payroll-template-draft";
import { PayrollHelp } from "./payroll-form-parts";
import partStyles from "./payroll-form-parts.module.css";
import styles from "./payroll-template-preview.module.css";

const tabs = [{ type: "employee", label: "Nhân sự" }, { type: "department", label: "Phòng ban" }, { type: "position", label: "Vị trí" },
  { type: "jobTitle", label: "Chức vụ" }, { type: "permissionGroup", label: "Quyền" }] as const;
const scopes = [{ value: "all", label: "Xem tất cả" }, { value: "company", label: "Xem theo công ty" },
  { value: "branch", label: "Xem theo chi nhánh" }, { value: "department", label: "Xem theo phòng ban" }];
type Entry = PayrollViewerSubject & { name: string; displayName?: string };
function entries(options?: PayrollTemplateOptions): Entry[] {
  return options ? [
    ...options.people.map(row => ({ type: "employee" as const, id: row.id, name: `${row.code} – ${row.fullName}`, displayName: row.fullName })),
    ...options.departments.map(row => ({ type: "department" as const, ...row })), ...options.positions.map(row => ({ type: "position" as const, ...row })),
    ...(options.jobTitles ?? []).map(row => ({ type: "jobTitle" as const, ...row })), ...(options.permissionGroups ?? []).map(row => ({ type: "permissionGroup" as const, ...row }))
  ] : [];
}
const key = (subject: PayrollViewerSubject) => `${subject.type}:${subject.id}`;

function ViewerSubjects({ value, onChange, options, disabled, index }: {
  value: PayrollViewerSubject[]; onChange: (value: PayrollViewerSubject[]) => void; options?: PayrollTemplateOptions; disabled: boolean; index: number;
}) {
  const [open, setOpen] = useState(false), [query, setQuery] = useState(""), [tab, setTab] = useState<PayrollViewerSubject["type"]>("employee");
  const [result, setResult] = useState<Awaited<ReturnType<typeof getPayrollTemplateOptions>>>();
  const [known, setKnown] = useState<Entry[]>(entries(options));
  const anchor = useRef<HTMLDivElement>(null), menu = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), input = useRef<HTMLInputElement>(null);
  const id = useId();
  useFloatingMenu(open, anchor, menu, undefined);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(() => { void getPayrollTemplateOptions(query).then(next => {
      if (!active) return; setResult(next);
      if (next.ok) setKnown(current => [...new Map([...current, ...entries(next.data)].map(row => [key(row), row])).values()]);
    }).catch(() => { if (active) setResult({ ok: false, error: "Không tải được danh sách đối tượng." }); }); }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [open, query]);
  useEffect(() => {
    if (!open) return;
    input.current?.focus({ preventScroll: true });
    const outside = (event: Event) => { if (!anchor.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape, true);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape, true); };
  }, [open]);
  const names = new Map([...known, ...entries(options)].map(row => [key(row), row.displayName ?? row.name]));
  const available = entries(result?.ok ? result.data : options).filter(row => row.type === tab && !value.some(selected => key(selected) === key(row))
    && row.name.toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi")));
  return <div className={styles.peoplePicker} ref={anchor}>
    <div className={styles.peopleControl}>
      {value.map(subject => <span className={styles.personChip} key={key(subject)}>{names.get(key(subject)) ?? subject.id}
        <button type="button" disabled={disabled} aria-label={`Bỏ ${names.get(key(subject)) ?? subject.id}`}
          onClick={() => onChange(value.filter(row => key(row) !== key(subject)))}><X size={13} /></button></span>)}
      <button type="button" ref={trigger} disabled={disabled || value.length >= 100} aria-label={`Nhân sự có quyền xem ${index + 1}`} aria-expanded={open} aria-controls={id}
        onClick={() => { setOpen(!open); setQuery(""); setResult(undefined); }}>{!value.length && <span>Chọn...</span>}<MagnifyingGlass size={16} /></button>
    </div>
    {open && <div id={id} ref={menu} className={`${styles.peopleMenu} ${styles.viewerMenu}`} role="group" aria-label="Chọn đối tượng được xem">
      <div className={styles.subjectTabs}>{tabs.map(item => <button type="button" key={item.type} aria-pressed={tab === item.type}
        onClick={() => setTab(item.type)}>{item.label}</button>)}</div>
      <FormInput ref={input} type="search" value={query} maxLength={120} aria-label="Tìm đối tượng có quyền xem" placeholder="Tìm kiếm"
        onChange={event => { setQuery(event.currentTarget.value); setResult(undefined); }} />
      <div>{available.map(subject => <button type="button" key={key(subject)} onClick={() => { onChange([...value, { type: subject.type, id: subject.id }]); setOpen(false); trigger.current?.focus(); }}>{subject.name}</button>)}</div>
      {!result && <small role="status">Đang tìm kiếm…</small>}{result && !result.ok && <p role="alert">{result.error}</p>}
      {result?.ok && !available.length && <p>Không tìm thấy đối tượng.</p>}
    </div>}
  </div>;
}

export function PayrollViewerRules({ value, onChange, options, disabled, errors }: {
  errors: DraftErrors; value: PayrollViewerDraft[]; onChange: (value: PayrollViewerDraft[]) => void; options?: PayrollTemplateOptions; disabled: boolean;
}) {
  const rows = value.length ? value : [{ subjects: [], scope: "" as const }];
  const update = (index: number, patch: Partial<PayrollViewerDraft>) => onChange(rows.map((row, at) => at === index ? { ...row, ...patch } : row));
  return <div className={styles.viewerRules}>
    {rows.map((row, index) => <div key={index} className={styles.viewerRule}>
      <div className={styles.viewerControl}><div className={styles.viewerLabel}>Nhân sự có quyền xem<PayrollHelp label="Nhân sự có quyền xem">Nhân sự chỉ có quyền xem danh sách bảng lương tại trang cá nhân</PayrollHelp></div><ViewerSubjects index={index} value={row.subjects} options={options} disabled={disabled} onChange={subjects => update(index, { subjects })} /></div>
      <div className={styles.viewerControl}><div className={styles.viewerLabel}>Xem theo</div><FormSelect ariaLabel={`Xem theo ${index + 1}`} menuLabel="Xem theo" placeholder="Chọn..." clearable floating value={row.scope}
        disabled={disabled} options={scopes} onValueChange={scope => update(index, { scope: scope as PayrollViewerDraft["scope"] })} />
        {errors[`viewer:${index}`] && <small className={partStyles.fieldError}>{errors[`viewer:${index}`]}</small>}</div>
      <button type="button" disabled={disabled} aria-label={`Xóa quyền xem ${index + 1}`} onClick={() => onChange(rows.filter((_, at) => at !== index))}><X size={16} /></button>
    </div>)}
    <button type="button" disabled={disabled || rows.length >= 30} aria-label="Thêm quyền xem" onClick={() => onChange([...rows, { subjects: [], scope: "" }])}><Plus size={16} /></button>
  </div>;
}
