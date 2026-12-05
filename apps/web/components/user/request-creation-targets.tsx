"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { requestCreationTargetsAction } from "@/lib/request-actions";
import type { RequestCreationTarget } from "@/lib/request-format";

const RequestTargetsContext = createContext<{
  allowed: boolean;
  selected: RequestCreationTarget[];
  setSelected: (targets: RequestCreationTarget[]) => void;
} | null>(null);

export function RequestTargetsProvider({ allowed, children }: { allowed: boolean; children: ReactNode }) {
  const [selected, setSelected] = useState<RequestCreationTarget[]>([]);
  return <RequestTargetsContext.Provider value={{ allowed, selected, setSelected }}>{children}</RequestTargetsContext.Provider>;
}

export function useRequestTargets() {
  return useContext(RequestTargetsContext);
}

export function RequestTargetsField() {
  const targets = useRequestTargets();
  const [multiple, setMultiple] = useState(false);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<{ query: string; employees: RequestCreationTarget[]; error?: string } | null>(null);
  const searching = query.trim();
  const allowed = targets?.allowed;

  useEffect(() => {
    if (!allowed || !searching) return;
    let current = true;
    const timer = setTimeout(async () => {
      const result = await requestCreationTargetsAction(searching);
      if (!current) return;
      const data = result.ok && result.data.allowed ? { employees: result.data.employees } : { employees: [], error: result.ok ? "Bạn chưa có quyền tạo hộ." : result.error };
      setSearch({ query: searching, ...data });
    }, 230);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [allowed, searching]);

  if (!targets) return null;
  if (!targets.allowed) return <p className="leave-save-error" role="alert">Bạn chưa có quyền tạo hộ đơn từ.</p>;
  const matching = search?.query === searching ? search : null;

  return (
    <div className="request-targets leave-simple-description">
      <label className="request-targets-multiple">
        <input type="checkbox" checked={multiple} onChange={(event) => {
          setMultiple(event.target.checked);
          if (!event.target.checked) targets.setSelected(targets.selected.slice(0, 1));
        }} />
        Tạo đơn cho nhiều người
      </label>
      <label className="leave-field request-outline-field">
        <span>Nhân sự cần tạo đơn <strong>*</strong></span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo tên hoặc mã nhân viên" autoComplete="off" />
      </label>
      {searching && (
        <div className="request-target-results" aria-label="Kết quả tìm nhân sự">
          {matching ? matching.error ? <p role="alert">{matching.error}</p> : (
            matching.employees.length ? matching.employees.map((employee) => (
              <button key={employee.id} type="button" className="leave-reason-option" disabled={targets.selected.some((item) => item.id === employee.id) || (multiple && targets.selected.length >= 25)} onClick={() => {
                targets.setSelected(multiple ? [...targets.selected, employee] : [employee]);
                setQuery("");
              }}>
                <span>{employee.fullName} · {employee.code}</span>
                <small>{employee.department.name}</small>
              </button>
            )) : <p>Không tìm thấy nhân viên trong phạm vi quản lý.</p>
          ) : <p aria-live="polite">Đang tìm…</p>}
        </div>
      )}
      {targets.selected.length > 0 && (
        <ul className="request-target-list" aria-label="Nhân sự đã chọn">
          {targets.selected.map((employee) => (
            <li key={employee.id}>
              <button type="button" className="secondary-button" aria-label={`Bỏ ${employee.fullName}`} onClick={() => targets.setSelected(targets.selected.filter((item) => item.id !== employee.id))}>
                {employee.fullName} · {employee.code} <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
