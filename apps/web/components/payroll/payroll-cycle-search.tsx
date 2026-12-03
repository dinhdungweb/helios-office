"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { Button, FormInput, IconButton } from "@/components/ui/primitives";
import { CaretDown, MagnifyingGlass, SlidersHorizontal, X } from "@/lib/icons";
import { payrollCyclePath, payrollCycleStatusLabels } from "@/lib/payroll-cycle";
import type { PayrollListParams } from "./payroll-list-controls";
import { PayrollSaveShortcut } from "./payroll-cycle-shortcuts";
import styles from "./payroll-list.module.css";

const statusOptions = [
  { value: "", label: "Tất cả trạng thái" },
  ...Object.entries(payrollCycleStatusLabels).map(([value, label]) => ({ value, label }))
];

function ScopeFilter({ label, options, selected, onChange }: {
  label: string; options: string[]; selected: string[]; onChange: (values: string[]) => void;
}) {
  return <div className={styles.scopeFilter}>
    <span>{label} <small>thuộc</small></span>
    <details className={styles.scopeChoices}>
      <summary aria-label={label}>{selected.length ? selected.join(", ") : "Chọn nhiều"} <CaretDown size={14} /></summary>
      <div className={styles.scopeOptions}>
        {options.length ? options.map((name) => <FormCheckbox key={name} label={name} checked={selected.includes(name)} onChange={(event) => {
          onChange(event.target.checked ? [...selected, name] : selected.filter((value) => value !== name));
        }} />) : <span>Chưa có lựa chọn</span>}
      </div>
    </details>
  </div>;
}

export function PayrollCycleSearch({ query, params, departments, positions, selectedDepartments, selectedPositions }: {
  query: string; params: PayrollListParams; departments: string[]; positions: string[];
  selectedDepartments: string[]; selectedPositions: string[];
}) {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [terms, setTerms] = useState(query);
  const [selectedDepts, setSelectedDepts] = useState(selectedDepartments);
  const [selectedJobs, setSelectedJobs] = useState(selectedPositions);
  const [status, setStatus] = useState(params.status ?? "");
  const [showStatus, setShowStatus] = useState(Boolean(params.status));
  const [matchAny, setMatchAny] = useState(params.match === "any");

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Element && event.target.closest("dialog[open]")) return;
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener("pointerdown", dismiss);
    return () => window.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function filterValues() {
    const values = new URLSearchParams();
    if (terms.trim()) values.set("q", terms.trim());
    for (const key of ["sort", "view", "cols"] as const) if (params[key]) values.set(key, params[key]);
    if (selectedDepts.length) values.set("departments", JSON.stringify(selectedDepts));
    if (selectedJobs.length) values.set("positions", JSON.stringify(selectedJobs));
    if (status) values.set("status", status);
    if (matchAny) values.set("match", "any");
    return values;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const values = filterValues();
    setOpen(false);
    router.push((values.size ? `${payrollCyclePath}?${values}` : payrollCyclePath) as Route);
  }

  return <div className={styles.cycleSearch} ref={root} onKeyDown={(event) => {
    if (event.key === "Escape" && open) { setOpen(false); trigger.current?.focus(); }
  }}>
    <form className="user-top-search" role="search" onSubmit={submit}>
      <MagnifyingGlass size={17} aria-hidden="true" />
      <input aria-label="Tìm kiếm bảng lương" type="search" placeholder="Tìm kiếm" value={terms} maxLength={120} onChange={(event) => setTerms(event.target.value)} />
      <button className="icon-button" type="button" ref={trigger} aria-label="Bộ lọc tìm kiếm" aria-expanded={open}
        aria-controls="payroll-search-options" onClick={() => setOpen((value) => !value)}><SlidersHorizontal size={16} aria-hidden="true" /></button>
    </form>
    {open && <form className={styles.searchPanel} id="payroll-search-options" onSubmit={submit} aria-label="Tìm kiếm nâng cao">
      <header><strong>Tìm kiếm</strong><IconButton label="Đóng tìm kiếm" onClick={() => { setOpen(false); trigger.current?.focus(); }}><X size={17} /></IconButton></header>
      <div className={styles.searchFields}>
        <FormInput aria-label="Từ khóa" placeholder="Từ khóa" value={terms} maxLength={120} onChange={(event) => setTerms(event.target.value)} />
        <ScopeFilter label="Phòng ban áp dụng" options={departments} selected={selectedDepts} onChange={setSelectedDepts} />
        <ScopeFilter label="Vị trí áp dụng" options={positions} selected={selectedJobs} onChange={setSelectedJobs} />
        {showStatus && <FormSelect ariaLabel="Trạng thái" menuLabel="Trạng thái" placeholder="Tất cả trạng thái" options={statusOptions} defaultValue={status} onValueChange={setStatus} floating />}
        <div className={styles.conditionButtons}>
          <Button onClick={() => { setShowStatus((value) => !value); if (showStatus) setStatus(""); }}>{showStatus ? "Bỏ điều kiện" : "+ Điều kiện"}</Button>
          <Button aria-pressed={matchAny} onClick={() => setMatchAny((value) => !value)}>Hoặc</Button>
        </div>
      </div>
      <footer><Button type="submit" variant="primary">Tìm kiếm</Button><PayrollSaveShortcut filters={filterValues} /></footer>
    </form>}
  </div>;
}
