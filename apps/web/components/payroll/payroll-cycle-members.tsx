"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, ModalDialog, ToolbarActions } from "@/components/ui/primitives";
import type { AddPayrollMembers, PayrollCycleScopeOptions, PayrollMemberOption } from "@/lib/payroll-cycle";
import { addPayrollMembersAction, findPayrollMemberOptions, getPayrollCycleScopeOptions } from "@/lib/payroll-template-actions";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-detail.module.css";

const selectionModes = [
  { value: "filters", label: "Thêm theo bộ lọc" },
  { value: "employees", label: "Thêm theo nhân sự" }
] as const;

export function PayrollCycleMembers({ id, onClose }: { id: string; onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<AddPayrollMembers["mode"]>("filters");
  const [options, setOptions] = useState<PayrollCycleScopeOptions | null>(null);
  const [candidates, setCandidates] = useState<PayrollMemberOption[]>([]);
  const [selected, setSelected] = useState<PayrollMemberOption[]>([]);
  const [department, setDepartment] = useState("");
  const [position, setPosition] = useState("");
  const [showPosition, setShowPosition] = useState(false);
  const [match, setMatch] = useState<"all" | "any">("all");
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => { dialog.current?.showModal(); }, []);

  useEffect(() => {
    if (mode !== "filters" || options || verification) return;
    let active = true;
    void getPayrollCycleScopeOptions().then((result) => {
      if (!active) return;
      if (result.ok) setOptions(result.data);
      else {
        setError(result.error);
        setVerification(result.verification ?? null);
      }
    }).catch(() => { if (active) setError("Không tải được phòng ban và vị trí."); });
    return () => { active = false; };
  }, [mode, options, retry, verification]);

  useEffect(() => {
    if (mode !== "employees" || verification) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void findPayrollMemberOptions(id, query).then((result) => {
        if (!active) return;
        setSearched(query);
        if (result.ok) {
          setCandidates(result.data);
          setError("");
        } else {
          setCandidates([]);
          setError(result.error);
          setVerification(result.verification ?? null);
        }
      }).catch(() => { if (active) { setSearched(query); setError("Không tìm được nhân sự."); } });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [id, mode, query, retry, verification]);

  function close() {
    if (!busy) dialog.current?.close();
  }

  const departmentChoices = [{ value: "", label: "Chọn phòng ban" }, ...(options?.departments.map(({ id, name }) => ({ value: id, label: name })) ?? [])];
  const positionChoices = [{ value: "", label: "Chọn vị trí" }, ...(options?.positions.map(({ id, name }) => ({ value: id, label: name })) ?? [])];
  const canSubmit = mode === "employees" ? selected.length > 0 : Boolean(department || position);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || verification || !canSubmit) return;
    const criteria: AddPayrollMembers = mode === "employees"
      ? { mode, employeeIds: selected.map(({ id }) => id) }
      : { mode, match, departmentIds: department ? [department] : [], positionIds: position ? [position] : [] };
    setError("");
    setBusy(true);
    try {
      const result = await addPayrollMembersAction(id, criteria);
      if (result.ok) {
        dialog.current?.close();
        router.refresh();
      } else {
        setError(result.error);
        setVerification(result.verification ?? null);
      }
    } catch {
      setError("Không thêm được nhân sự. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return <ModalDialog className={styles.membersDialog} ref={dialog} title="Thêm nhân sự vào bảng lương" onCloseRequest={close}
    onClose={onClose} onCancel={(event) => { if (busy) event.preventDefault(); }}>
    <form className={styles.membersForm} onSubmit={submit} hidden={Boolean(verification)}>
      <div className={styles.membersBody}>
        <fieldset className={styles.membersModes} disabled={busy}>
          <legend className="sr-only">Cách thêm nhân sự</legend>
          {selectionModes.map(({ value, label }) => <label key={value}>
            <input type="radio" name="selection-mode" checked={mode === value} onChange={() => { setMode(value); setError(""); }} /> {label}
          </label>)}
        </fieldset>
        {mode === "filters" ? <section className={styles.memberFilters} aria-labelledby="payroll-member-filter">
          <h3 id="payroll-member-filter">Lọc nhân sự</h3>
          {options ? <>
            <FormSelect ariaLabel="Phòng ban" menuLabel="Phòng ban" placeholder="Chọn phòng ban" options={departmentChoices}
              defaultValue={department} onValueChange={setDepartment} disabled={busy} floating />
            {showPosition && <FormSelect ariaLabel="Vị trí" menuLabel="Vị trí" placeholder="Chọn vị trí" options={positionChoices}
              defaultValue={position} onValueChange={setPosition} disabled={busy} floating />}
            {showPosition ? <fieldset className={styles.membersModes} disabled={busy}>
              <legend className="sr-only">Kết hợp điều kiện</legend>
              <label><input type="radio" name="match" checked={match === "all"} onChange={() => setMatch("all")} /> Đồng thời</label>
              <label><input type="radio" name="match" checked={match === "any"} onChange={() => setMatch("any")} /> Hoặc</label>
            </fieldset> : <Button disabled={busy} onClick={() => setShowPosition(true)}>+ Điều kiện</Button>}
          </> : error ? <Button onClick={() => { setError(""); setRetry((value) => value + 1); }}>Thử lại</Button>
            : <p role="status">Đang tải điều kiện lọc…</p>}
        </section> : <section className={styles.memberFilters} aria-label="Chọn nhân sự vào bảng lương">
          <FormField label="Chọn nhân sự thêm vào bảng lương">
            <FormInput type="search" placeholder="Nhập tên hoặc mã nhân sự" value={query} maxLength={120} disabled={busy}
              onChange={(event) => setQuery(event.currentTarget.value)} />
          </FormField>
          {selected.length > 0 && <div className={styles.selectedMembers} aria-label="Nhân sự đã chọn">
            {selected.map((employee) => <button type="button" key={employee.id} disabled={busy}
              aria-label={`Bỏ chọn ${employee.fullName}`}
              onClick={() => setSelected((current) => current.filter(({ id }) => id !== employee.id))}>{employee.fullName} ×</button>)}
          </div>}
          {searched !== query ? <p role="status">Đang tìm nhân sự…</p>
            : candidates.length ? <fieldset className={styles.memberResults} disabled={busy}>
              <legend className="sr-only">Kết quả tìm nhân sự</legend>
              {candidates.map((employee) => <FormCheckbox key={employee.id}
                label={`${employee.code} · ${employee.fullName} · ${employee.department.name}`}
                checked={selected.some(({ id }) => id === employee.id)}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setSelected((current) => checked ? [...current, employee] : current.filter(({ id }) => id !== employee.id));
                }} />)}
            </fieldset> : !error && <p role="status">Không tìm thấy nhân sự có thể thêm.</p>}
        </section>}
        {error && <p className={styles.actionError} role="alert">{error}</p>}
      </div>
      <ToolbarActions className={styles.membersFooter}>
        <Button onClick={close} disabled={busy}>Hủy bỏ</Button>
        <Button type="submit" variant="primary" isLoading={busy} disabled={!canSubmit}>Cập nhật</Button>
      </ToolbarActions>
    </form>
    {verification && <div className={styles.mutationBody}>
      <TwoFactorPanel mode="login" status={verification} onDone={() => { setVerification(null); setError(""); }} />
    </div>}
  </ModalDialog>;
}
