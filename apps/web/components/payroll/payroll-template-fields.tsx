"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, FormTextarea } from "@/components/ui/primitives";
import { MagnifyingGlass, X } from "@/lib/icons";
import { getPayrollTemplateOptions } from "@/lib/payroll-template-actions";
import type { PayrollTemplateDefaults, PayrollTemplateOptions } from "@/lib/payroll-template";
import styles from "./payroll-template-preview.module.css";

type Person = PayrollTemplateOptions["people"][number];

function TemplatePeoplePicker({ label, value, people, onChange, disabled, limit }: {
  label: string; value: string[]; people: Person[]; onChange: (ids: string[]) => void; disabled: boolean; limit: number;
}) {
  const anchor = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false), [query, setQuery] = useState("");
  const [result, setResult] = useState<Awaited<ReturnType<typeof getPayrollTemplateOptions>>>();
  const [known, setKnown] = useState(people);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(() => {
      void getPayrollTemplateOptions(query).then(next => {
        if (!active) return;
        setResult(next);
        if (next.ok) setKnown(current => [...new Map([...current, ...next.data.people].map(person => [person.id, person])).values()]);
      }).catch(() => { if (active) setResult({ ok: false, error: "Không tải được danh sách nhân sự." }); });
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [open, query]);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const outside = (event: Event) => { if (!anchor.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  const names = new Map([...people, ...known].map(person => [person.id, person]));
  return <div className={styles.peoplePicker} ref={anchor}>
    <div className={styles.peopleControl}>
      {value.map(personId => <span key={personId} className={styles.personChip}>{names.get(personId)?.fullName ?? personId}
        <button type="button" aria-label={`Bỏ ${names.get(personId)?.fullName ?? personId}`} disabled={disabled}
          onClick={() => onChange(value.filter(selected => selected !== personId))}><X size={13} /></button></span>)}
      <button ref={trigger} type="button" aria-label={label} aria-expanded={open} aria-controls={id} disabled={disabled || value.length >= limit}
        onClick={() => { setOpen(!open); setQuery(""); setResult(undefined); }}>
        {!value.length && <span>{label}</span>}<MagnifyingGlass size={16} aria-hidden="true" />
      </button>
    </div>
    {open && <div className={styles.peopleMenu} id={id} role="group" aria-label={label}>
      <FormInput ref={input} type="search" value={query} placeholder="Tìm kiếm" aria-label={`Tìm ${label.toLocaleLowerCase("vi")}`}
        onChange={event => { setQuery(event.currentTarget.value); setResult(undefined); }} maxLength={120} />
      {result?.ok ? <div>{result.data.people.filter(person => !value.includes(person.id)).map(person => <button type="button" key={person.id}
        onClick={() => { onChange([...value, person.id]); setOpen(false); trigger.current?.focus(); }}>{person.code} – {person.fullName}</button>)}</div>
        : <p role={result ? "alert" : "status"}>{result?.error ?? "Đang tìm nhân sự…"}</p>}
      {result?.ok && !result.data.people.some(person => !value.includes(person.id)) && <p>Không tìm thấy nhân sự.</p>}
    </div>}
  </div>;
}

export function PayrollTemplateGeneralFields({ value, onChange, disabled, initialPeople }: {
  value: PayrollTemplateDefaults; onChange: (value: PayrollTemplateDefaults) => void; disabled: boolean; initialPeople: Person[];
}) {
  const [options, setOptions] = useState<PayrollTemplateOptions>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void getPayrollTemplateOptions().then(result => {
      if (!active) return;
      if (result.ok) { setOptions(result.data); setError(""); }
      else setError(result.error);
    }).catch(() => { if (active) setError("Không tải được phạm vi áp dụng."); });
    return () => { active = false; };
  }, [attempt]);
  const update = (patch: Partial<PayrollTemplateDefaults>) => onChange({ ...value, ...patch });
  return <>
    <FormField label="Từ khóa đại diện *" className={styles.floatingField}>
      <FormInput value={value.keyword} required maxLength={64} placeholder=" " pattern="[A-Za-z_][A-Za-z0-9_]{0,63}"
        disabled={disabled} onChange={event => update({ keyword: event.currentTarget.value.toUpperCase() })} />
    </FormField>
    <fieldset className={styles.source} disabled={disabled}><legend>Danh sách nhân sự</legend>
      <label><input type="radio" name="template-source" checked={value.source === "attendance"} onChange={() => update({ source: "attendance" })} /> Lấy từ bảng chấm công</label>
      <label><input type="radio" name="template-source" checked={value.source === "manual"} onChange={() => update({ source: "manual" })} /> Cập nhật thủ công</label>
    </fieldset>
    {value.source === "attendance" && <>
      <div className={styles.labeledControl}><span>Lấy từ bảng chấm công</span><FormSelect ariaLabel="Lấy từ bảng chấm công" menuLabel="Bảng chấm công"
        value="company" options={[{ value: "company", label: "Bảng chấm công toàn công ty" }]} placeholder="Chọn bảng chấm công" floating disabled={disabled} /></div>
      <AssignmentMultiSelect label="Phòng ban áp dụng" value={value.departmentIds} onChange={departmentIds => update({ departmentIds })}
        options={options?.departments.map(row => ({ value: row.id, label: row.name })) ?? []} disabled={disabled || !options} />
      <AssignmentMultiSelect label="Vị trí áp dụng" value={value.positionIds} onChange={positionIds => update({ positionIds })}
        options={options?.positions.map(row => ({ value: row.id, label: row.name })) ?? []} disabled={disabled || !options} />
      <small className={styles.hint}>Để trống phòng ban hoặc vị trí để lấy tất cả trong phạm vi được quản lý.</small>
    </>}
    {error && <div role="alert">{error} <Button onClick={() => { setError(""); setAttempt(attempt + 1); }}>Thử lại</Button></div>}
    <TemplatePeoplePicker label="Người quản lý" value={value.managerIds} people={[...initialPeople, ...(options?.people ?? [])]}
      onChange={managerIds => update({ managerIds })} disabled={disabled} limit={20} />
    <TemplatePeoplePicker label="Người theo dõi" value={value.followerIds} people={[...initialPeople, ...(options?.people ?? [])]}
      onChange={followerIds => update({ followerIds })} disabled={disabled} limit={50} />
    <div className={styles.metadataRow}>
      <div className={styles.labeledControl}><span>Hình thức lương</span><FormSelect ariaLabel="Hình thức lương" menuLabel="Hình thức lương"
        value={value.payrollMethod ?? "day_work"} options={[{ value: "day_work", label: "Lương ngày công" }, { value: "piecework", label: "Lương khoán" }]}
        floating disabled={disabled} placeholder="Chọn hình thức" onValueChange={method => update({ payrollMethod: method === "piecework" ? "piecework" : "day_work" })} /></div>
      <div className={styles.labeledControl}><span>Hiển thị phiếu lương</span><FormSelect ariaLabel="Hiển thị phiếu lương" menuLabel="Hiển thị phiếu lương"
        value={value.showPayslip ? "yes" : "no"} options={[{ value: "yes", label: "Có" }, { value: "no", label: "Không" }]}
        floating disabled={disabled} placeholder="Chọn…" onValueChange={show => update({ showPayslip: show === "yes" })} /></div>
    </div>
    <FormField label="Mô tả" className={styles.floatingField}><FormTextarea value={value.description} placeholder=" " maxLength={2000}
      disabled={disabled} onChange={event => update({ description: event.currentTarget.value })} /></FormField>
  </>;
}
