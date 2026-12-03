"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormCheckbox, FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, FormTextarea, IconButton, ResponsiveTable, ToolbarActions } from "@/components/ui/primitives";
import { MagnifyingGlass, X } from "@/lib/icons";
import { payrollColumnLetter, payrollIdentityColumns, type PayrollCycleConfiguration, type PayrollCycleListUrl, type PayrollCyclePerson } from "@/lib/payroll-cycle";
import { payrollSources, payrollSystems } from "@/lib/payroll-template";
import { findPayrollCycleConfigurationPeople, updatePayrollCycleConfiguration } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-cycle-edit.module.css";

function PeoplePicker({ id, label, people, max, onChange, disabled }: {
  id: string; label: string; people: PayrollCyclePerson[]; max: number; onChange: (people: PayrollCyclePerson[]) => void; disabled: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const target = useRef<HTMLButtonElement>(null);
  const optionsId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof findPayrollCycleConfigurationPeople>>>();

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(() => {
      void findPayrollCycleConfigurationPeople(id, query).then((next) => { if (active) setResult(next); })
        .catch(() => { if (active) setResult({ ok: false, error: "Không tải được danh sách nhân sự." }); });
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [id, open, query]);

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    function outside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") { setOpen(false); target.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return <div className={styles.control} ref={container}>
    <span>{label}</span>
    <div className={styles.peopleControl}>
      {people.map((person) => <span className={styles.person} key={person.id}>
        {person.code} – {person.fullName}
        <button type="button" aria-label={`Bỏ chọn ${person.fullName}`} disabled={disabled}
          onClick={() => onChange(people.filter(({ id }) => id !== person.id))}><X size={13} aria-hidden="true" /></button>
      </span>)}
      <button className={styles.peopleTrigger} type="button" aria-label={`Chọn ${label.toLocaleLowerCase("vi")}`} ref={target}
        aria-expanded={open} aria-controls={optionsId} disabled={disabled || people.length >= max}
        onClick={() => { setQuery(""); setResult(undefined); setOpen(!open); }}>
        {!people.length && <span>Chọn nhân sự</span>}<MagnifyingGlass size={16} aria-hidden="true" />
      </button>
    </div>
    {open && <div className={styles.peopleOptions} id={optionsId} role="group" aria-label={label}>
      <FormInput ref={search} type="search" aria-label={`Tìm ${label.toLocaleLowerCase("vi")}`} value={query}
        onChange={(event) => { setResult(undefined); setQuery(event.currentTarget.value); }} maxLength={120} disabled={disabled} />
      {result?.ok ? (
        <div className={styles.peopleResults}>
          {result.data.filter((person) => !people.some(({ id }) => id === person.id)).map((person) => (
            <button type="button" key={person.id} disabled={disabled || people.length >= max} onClick={() => {
              onChange([...people, person]); setOpen(false); target.current?.focus();
            }}>{person.code} – {person.fullName}</button>
          ))}
          {!result.data.some((person) => !people.some(({ id }) => id === person.id)) && <p>Không tìm thấy nhân sự.</p>}
        </div>
      ) : <p role={result ? "alert" : "status"}>{result?.error ?? "Đang tìm nhân sự…"}</p>}
    </div>}
  </div>;
}

const choices = [{ value: "yes", label: "Có" }, { value: "no", label: "Không" }];

export function PayrollCycleEdit({ id, initial, returnTo }: {
  id: string; initial: PayrollCycleConfiguration; returnTo: PayrollCycleListUrl;
}) {
  const router = useRouter();
  const [managers, setManagers] = useState(initial.people.filter((person) => initial.managerIds.includes(person.id)));
  const [followers, setFollowers] = useState(initial.people.filter((person) => initial.followerIds.includes(person.id)));
  const [payDate, setPayDate] = useState(initial.payDate ?? "");
  const [dateKey, setDateKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || verification) return;
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    setBusy(true);
    setError("");
    try {
      const result = await updatePayrollCycleConfiguration(id, {
        expectedRevision: initial.revision, name: value("name"), keyword: value("keyword").toUpperCase(),
        description: value("description"), payDate: payDate || null, showPayslip: value("showPayslip") === "yes",
        managerIds: managers.map(({ id }) => id), followerIds: followers.map(({ id }) => id),
        columns: initial.columns.map(({ key }, index) => ({ key, label: value(`label-${index}`), showOnPayslip: form.has(`payslip-${index}`) }))
      });
      if (result.ok) { router.replace(returnTo); return; }
      setError(result.error);
      setVerification(result.verification ?? null);
    } catch {
      setError("Không cập nhật được bảng lương. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return <form className={styles.page} onSubmit={submit}>
    <div className={styles.body} hidden={Boolean(verification)}>
      <div className={styles.fields}>
        <FormField label="Tên bảng lương"><FormInput name="name" defaultValue={initial.name} required maxLength={180} disabled={busy} /></FormField>
        <FormField label="Từ khóa đại diện"><FormInput name="keyword" defaultValue={initial.keyword} className={styles.keyword}
          pattern="[A-Za-z_][A-Za-z0-9_]{0,63}" maxLength={64} required disabled={busy} /></FormField>
        <div className="form-field"><span>Ngày chi lương</span><div className={styles.dateControl}>
          <FormDatePicker key={dateKey} ariaLabel="Ngày chi lương" placeholder="Ngày chi lương" defaultValue={payDate}
            onValueChange={setPayDate} disabled={busy} />
          {payDate && <IconButton label="Xóa ngày chi lương" onClick={() => { setPayDate(""); setDateKey(dateKey + 1); }} disabled={busy}>
            <X size={16} aria-hidden="true" />
          </IconButton>}
        </div></div>
        <fieldset className={styles.source}>
          <legend>Danh sách nhân sự</legend>
          <label><input type="radio" name="people-source" disabled /> Lấy từ bảng chấm công</label>
          <label><input type="radio" name="people-source" defaultChecked /> Cập nhật thủ công</label>
        </fieldset>
        <PeoplePicker id={id} label="Người quản lý" people={managers} onChange={setManagers} max={20} disabled={busy} />
        <PeoplePicker id={id} label="Người theo dõi" people={followers} onChange={setFollowers} max={50} disabled={busy} />
        <div className={styles.two}>
          <FormField label="Nhân sự có quyền xem"><FormInput placeholder="Chọn…" disabled /></FormField>
          <FormField label="Xem theo"><FormInput placeholder="Chọn…" disabled /></FormField>
        </div>
        <div className={styles.two}>
          <FormField label="Liên kết bảng tổng hợp"><FormInput value="Không" disabled /></FormField>
          <div className="form-field"><span>Hiển thị phiếu lương</span>
            <FormSelect ariaLabel="Hiển thị phiếu lương" menuLabel="Hiển thị phiếu lương" name="showPayslip" options={choices}
              placeholder="Chọn…" defaultValue={initial.showPayslip ? "yes" : "no"} disabled={busy} />
          </div>
        </div>
        <FormField label="Mô tả"><FormTextarea name="description" placeholder="Mô tả" defaultValue={initial.description} maxLength={2000} disabled={busy} /></FormField>
      </div>
      <section className={styles.columns} aria-label="Cấu hình danh sách cột">
        <h2>Cấu hình danh sách cột</h2>
        {initial.columns.length ? <ResponsiveTable label="Cấu hình danh sách cột">
          <table className={styles.columnTable}>
            <thead><tr><th>Cột</th><th>Tiêu đề cột</th><th>Từ khóa cột</th><th>Giá trị cột</th><th>Phiếu lương</th></tr></thead>
            <tbody>
              {payrollIdentityColumns.map(({ key, label }, index) => (
                <tr key={key}><td>{payrollColumnLetter(index)}</td><td>{label}</td><td>{key}</td><td>{label}</td><td>—</td></tr>
              ))}
              {initial.columns.map((column, index) => <tr key={column.key}>
                <td>{payrollColumnLetter(index + payrollIdentityColumns.length)}</td>
                <td><FormInput aria-label={`Tiêu đề cột ${column.key}`} name={`label-${index}`} defaultValue={column.label}
                  required maxLength={120} disabled={busy} /></td>
                <td>{column.key}</td>
                <td>{column.source === "system" ? payrollSystems.find(({ value }) => value === column.value)?.label ?? column.value
                  : column.value || payrollSources.find(({ value }) => value === column.source)?.label || "Excel"}</td>
                <td>{column.source ? <FormCheckbox label="Hiện" aria-label={`Hiển thị ${column.label} trên phiếu lương`} name={`payslip-${index}`}
                  defaultChecked={column.showOnPayslip} disabled={busy} /> : "—"}</td>
              </tr>)}
            </tbody>
          </table>
        </ResponsiveTable> : <p>Chưa có danh sách cột đã cấu hình.</p>}
      </section>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
    {verification && <div className={styles.body}>
      <TwoFactorPanel mode="login" status={verification} onDone={() => { setVerification(null); setError(""); }} />
    </div>}
    <ToolbarActions className={styles.footer}>
      <Button type="submit" variant="primary" isLoading={busy} disabled={Boolean(verification)}>Cập nhật</Button>
      <Link className="secondary-button" href={returnTo}>Hủy bỏ</Link>
    </ToolbarActions>
  </form>;
}
