"use client";
import { useEffect, useRef, useState } from "react";
import { TemplatePicker } from "@/components/attendance/template-picker";
import { searchWorkflowOptions } from "@/lib/workflow-actions";
import css from "./workflow.module.css";

type Option = { value: string; label: string; description?: string };

// Employees (or departments) for the template designer and the run form, searched on the server.
export const WORKFLOW_CREATOR = "$creator";

export function WorkflowPeoplePicker({ label, value, onChange, multiple = false, known = {}, disabled = false, type = "employee", placeholder, creatorOption = false }: {
  label: string;
  value: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
  known?: Record<string, string>;
  disabled?: boolean;
  type?: "employee" | "department";
  placeholder?: string;
  /** Trial's "Người tạo công việc", resolved when a process starts. */
  creatorOption?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Option[]>([]);
  const [names, setNames] = useState<Record<string, string>>(known);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const sequence = useRef(0);
  useEffect(() => {
    if (disabled) return;
    const current = ++sequence.current;
    let alive = true;
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      searchWorkflowOptions(type, query).then((result) => {
        if (!alive || current !== sequence.current) return;
        setLoading(false);
        if (!result.ok) { setError(result.error); return; }
        const options = result.data.map((row) => ({ value: row.id, label: row.code ? `${row.code} - ${row.name}` : row.name, description: row.title || undefined }));
        setMatches(options);
        setNames((previous) => ({ ...previous, ...Object.fromEntries(result.data.map((row) => [row.id, row.name])) }));
      }).catch(() => { if (alive && current === sequence.current) { setLoading(false); setError("Không tải được danh sách. Thử lại sau."); } });
    }, 200);
    return () => { alive = false; clearTimeout(timer); };
  }, [query, type, disabled]);
  const missing = value.filter((id) => id !== WORKFLOW_CREATOR && !names[id] && !matches.some((row) => row.value === id)).join(",");
  useEffect(() => {
    if (!missing) return;
    let alive = true;
    searchWorkflowOptions(type, "", missing.split(",")).then((result) => {
      if (alive && result.ok) setNames((previous) => ({ ...previous, ...Object.fromEntries(result.data.map((row) => [row.id, row.name])) }));
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [missing, type]);
  const creator = { value: WORKFLOW_CREATOR, label: "Người tạo công việc", description: "Tự động chọn" };
  const options = [...(creatorOption ? [creator] : []), ...matches, ...value.filter((id) => id !== WORKFLOW_CREATOR && !matches.some((row) => row.value === id)).map((id) => ({ value: id, label: names[id] ?? "Đang tải…" }))];
  return <div className={css.field}><span>{label}</span><TemplatePicker label={label} placeholder={placeholder ?? "Chọn..."} value={value} options={options} multiple={multiple}
    onChange={(ids) => onChange(multiple ? ids : ids.slice(-1))} onSearchChange={setQuery} loading={loading} error={error} disabled={disabled} searchIcon /></div>;
}

// Reference lookups for form fields ("user"/"users" are employees, "department" departments).
export async function searchWorkflowReferences(type: string, q: string, ids: string[] = []) {
  const result = await searchWorkflowOptions(type === "department" ? "department" : "employee", q, ids);
  return result.ok ? { ok: true as const, data: result.data.map((row) => ({ id: row.id, name: row.code && type !== "department" ? `${row.code} - ${row.name}` : row.name })) } : result;
}
