"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, FormInput } from "@/components/ui/primitives";
import { MagnifyingGlass, X } from "@/lib/icons";
import { getPayrollTemplateOptions } from "@/lib/payroll-template-actions";
import type { PayrollTemplateOptions } from "@/lib/payroll-template";
import { allPositions, choosePositions, departmentTree, type DraftErrors, type PayrollTemplateDraft } from "@/lib/payroll-template-draft";
import { PayrollField } from "./payroll-form-parts";
import partStyles from "./payroll-form-parts.module.css";
import styles from "./payroll-template-preview.module.css";
import { PayrollViewerRules } from "./payroll-viewer-rules";

type Person = PayrollTemplateOptions["people"][number];
const scheduleOptions = [
  { value: "none", label: "Không tạo" }, { value: "last_day", label: "Ngày cuối cùng của tháng" },
  ...(["previous", "current"] as const).flatMap(month => Array.from({ length: 31 }, (_, index) => ({
    value: `${month}:${index + 1}`, label: `Ngày ${index + 1}`, description: `Bảng lương sẽ tạo tự động của tháng ${month === "previous" ? "trước" : "hiện tại"}`
  })))
];

function TemplatePeoplePicker({ label, placeholder, value, people, onChange, disabled, limit }: {
  label: string; placeholder: string; value: string[]; people: Person[]; onChange: (ids: string[]) => void; disabled: boolean; limit: number;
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
        <span className={partStyles.placeholder}>{!value.length && placeholder}</span><MagnifyingGlass size={16} aria-hidden="true" />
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

export function PayrollTemplateGeneralFields({ value, onChange, disabled, initialPeople, initialOptions, status, errors, onPayrolls }: {
  onPayrolls: (payrolls: NonNullable<PayrollTemplateOptions["payrolls"]>) => void;
  status?: { active: boolean; onChange: (active: boolean) => void }; errors: DraftErrors;
  value: PayrollTemplateDraft; onChange: (value: PayrollTemplateDraft) => void; disabled: boolean; initialPeople: Person[]; initialOptions?: PayrollTemplateOptions;
}) {
  const [options, setOptions] = useState<PayrollTemplateOptions>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void getPayrollTemplateOptions().then(result => {
      if (!active) return;
      if (result.ok) { setOptions(result.data); onPayrolls(result.data.payrolls ?? []); setError(""); }
      else setError(result.error);
    }).catch(() => { if (active) setError("Không tải được phạm vi áp dụng."); });
    return () => { active = false; };
  }, [attempt, onPayrolls]);
  const update = (patch: Partial<PayrollTemplateDraft>) => onChange({ ...value, ...patch });
  const people = [...new Map([...initialPeople, ...(options?.people ?? [])].map(person => [person.id, person])).values()];
  const catalog = options ?? initialOptions;
  const tree = departmentTree(catalog?.departments ?? []);
  const yesNo = [{ value: "yes", label: "Có" }, { value: "no", label: "Không" }];
  const flag = (selected?: boolean) => selected === undefined ? "" : selected ? "yes" : "no";
  const readFlag = (selected: string) => selected ? selected === "yes" : undefined;
  return <>
    <PayrollField label="Từ khoá đại diện" required empty={!value.keyword} error={errors.keyword} help="Thêm từ khóa đại diện để liên kết với bảng lương khác">
      <FormInput aria-label="Từ khoá đại diện" aria-required value={value.keyword} maxLength={64} placeholder="Từ khoá đại diện"
        disabled={disabled} onChange={event => update({ keyword: event.currentTarget.value.toUpperCase() })} />
    </PayrollField>
    {status && <fieldset className={styles.source} disabled={disabled}><legend>Trạng thái</legend>
      <label><input type="radio" name="template-status" checked={!status.active} onChange={() => status.onChange(false)} /> Không hoạt động</label>
      <label><input type="radio" name="template-status" checked={status.active} onChange={() => status.onChange(true)} /> Hoạt động</label>
    </fieldset>}
    <fieldset className={styles.source} disabled={disabled}><legend>Danh sách nhân sự</legend>
      <label><input type="radio" name="template-source" checked={value.source === "attendance"} onChange={() => update({ source: "attendance" })} /> Lấy từ bảng chấm công</label>
      <label><input type="radio" name="template-source" checked={value.source === "manual"} onChange={() => update({ source: "manual" })} /> Cập nhật thủ công</label>
    </fieldset>
    {value.source === "attendance" && <>
      <PayrollField label="Lấy từ bảng chấm công" empty={!value.attendance} help="Danh sách nhân sự bảng lương lấy từ bảng chấm công">
        <FormSelect ariaLabel="Lấy từ bảng chấm công" menuLabel="Bảng chấm công" clearable value={value.attendance}
          options={[{ value: "company", label: "Bảng công toàn bộ công ty" }, ...(catalog?.attendanceTemplates ?? []).map(row => ({ value: row.id, label: row.name }))]}
          onValueChange={attendance => update({ attendance })} placeholder="Lấy từ bảng chấm công" floating disabled={disabled || !options} />
      </PayrollField>
      <PayrollField label="Phòng ban áp dụng" required empty={!value.departmentIds.length} error={errors.departments}>
        <AssignmentMultiSelect plainList label="Phòng ban áp dụng" placeholder="Chọn phòng ban áp dụng" value={value.departmentIds}
          onChange={departmentIds => update({ departmentIds })}
          options={tree.map(row => ({ value: row.id, label: `${"─ ".repeat(row.depth)}${row.name}`, chipLabel: row.name }))} disabled={disabled || !options} />
      </PayrollField>
      <PayrollField label="Vị trí áp dụng" required empty={!value.positionIds.length} error={errors.positions}>
        <AssignmentMultiSelect plainList label="Vị trí áp dụng" placeholder="Chọn vị trí áp dụng" value={value.positionIds}
          onChange={positionIds => update({ positionIds: choosePositions(value.positionIds, positionIds) })}
          options={[{ value: allPositions, label: "Tất cả" }, ...(catalog?.positions ?? []).map(row => ({ value: row.id, label: row.name }))]} disabled={disabled || !options} />
      </PayrollField>
    </>}
    {error && <div role="alert">{error} <Button onClick={() => { setError(""); setAttempt(attempt + 1); }}>Thử lại</Button></div>}
    <PayrollField label="Người quản lý" empty={!value.managerIds.length}>
      <TemplatePeoplePicker label="Người quản lý" placeholder="Chọn người quản lý bảng lương" value={value.managerIds} people={people}
        onChange={managerIds => update({ managerIds })} disabled={disabled} limit={20} />
    </PayrollField>
    <PayrollField label="Người theo dõi" empty={!value.followerIds.length}>
      <TemplatePeoplePicker label="Người theo dõi" placeholder="Người theo dõi" value={value.followerIds} people={people}
        onChange={followerIds => update({ followerIds })} disabled={disabled} limit={50} />
    </PayrollField>
    <PayrollViewerRules value={value.viewerRules} onChange={viewerRules => update({ viewerRules })} disabled={disabled} errors={errors}
      options={options ? { ...options, people } : initialOptions} />
    <div className={styles.metadataRow}>
      <PayrollField label="Hình thức lương" empty={!value.payrollMethod}><FormSelect ariaLabel="Hình thức lương" menuLabel="Hình thức lương" clearable
        value={value.payrollMethod ?? ""} options={[{ value: "day_work", label: "Lương ngày công" }, { value: "piecework", label: "Lương khoán" }]}
        floating disabled={disabled} placeholder="Hình thức lương"
        onValueChange={method => update({ payrollMethod: method === "piecework" || method === "day_work" ? method : undefined })} /></PayrollField>
      <PayrollField label="Tự động tạo vào ngày" empty={!value.autoCreate}
        help="Vào ngày này hàng tháng, hệ thống sẽ tự động sinh ra bảng lương của tháng trước dựa trên loại bảng lương này"><FormSelect ariaLabel="Tự động tạo vào ngày" menuLabel="Tự động tạo vào ngày" clearable
        value={value.autoCreate?.mode === "day" ? `${value.autoCreate.month}:${value.autoCreate.day}` : value.autoCreate?.mode ?? ""}
        options={scheduleOptions} floating disabled={disabled} placeholder="Tự động tạo vào ngày" onValueChange={selected => {
          const [month, day] = selected.split(":");
          update({ autoCreate: !selected ? undefined : selected === "none" || selected === "last_day" ? { mode: selected, month: "current" }
            : { mode: "day", month: month === "previous" ? "previous" : "current", day: Number(day) } });
        }} /></PayrollField>
    </div>
    <div className={styles.metadataRow}>
      <PayrollField label="Liên kết bảng tổng hợp" empty={value.linkSummary === undefined}><FormSelect ariaLabel="Liên kết bảng tổng hợp" menuLabel="Liên kết bảng tổng hợp" clearable
        value={flag(value.linkSummary)} options={yesNo} floating disabled={disabled} placeholder="Liên kết bảng tổng hợp"
        onValueChange={selected => update({ linkSummary: readFlag(selected) })} /></PayrollField>
      <PayrollField label="Hiển thị phiếu lương" empty={value.showPayslip === undefined}><FormSelect ariaLabel="Hiển thị phiếu lương" menuLabel="Hiển thị phiếu lương" clearable
        value={flag(value.showPayslip)} options={yesNo} floating disabled={disabled} placeholder="Hiển thị phiếu lương"
        onValueChange={selected => update({ showPayslip: readFlag(selected) })} /></PayrollField>
    </div>
    <PayrollField label="Mô tả" empty={false}><FormInput aria-label="Mô tả" value={value.description} placeholder="Mô tả" maxLength={2000}
      disabled={disabled} onChange={event => update({ description: event.currentTarget.value })} /></PayrollField>
  </>;
}
