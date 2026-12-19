"use client";

import { useEffect, useRef, useState } from "react";
import { TemplatePicker } from "@/components/attendance/template-picker";
import { FormSelect } from "@/components/ui/form-controls";
import type { EmployeeCreateData } from "@/lib/employee-profile-api";
import { Plus, X } from "@/lib/icons";
import { searchWorkflowOptions } from "@/lib/workflow-actions";
import css from "./personnel-edit-related.module.css";

const types = [
  { value: "task", label: "Công việc" },
  { value: "manager", label: "Người quản lý trực tiếp", triggerLabel: "Quản lý" },
  { value: "mentor", label: "Người hướng dẫn", triggerLabel: "Hướng dẫn" },
  { value: "employee", label: "Nhân sự liên quan", triggerLabel: "Nhân sự" }
];
type RelatedRow = { key: number; kind: string; targetId: string; legacy?: boolean };
type Option = { value: string; label: string; description?: string };
type Task = { id: string; name: string; code?: string | null; title?: string };

function taskOption(task: Task): Option {
  return { value: task.id, label: task.name, description: [task.code, task.title].filter(Boolean).join(" · ") };
}

function initialRows(profile: Record<string, unknown>): RelatedRow[] {
  const saved = Array.isArray(profile.relatedObjects) ? profile.relatedObjects : [];
  return saved.length ? saved.map((row, key) => ({
    key, kind: row.kind ?? "", targetId: row.targetId ?? "", legacy: !row.targetId
  })) : [{ key: 0, kind: "", targetId: "" }];
}

function TaskPicker({ label, selected, onSelect }: {
  label: string; selected?: Option; onSelect: (task?: Option) => void;
}) {
  const [query, setQuery] = useState<string | null>(null);
  const [tasks, setTasks] = useState<Option[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Only request suggestions when the picker opens or the user types.
  useEffect(() => {
    if (query === null) return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const result = await searchWorkflowOptions("task", query.trim().slice(0, 100));
        if (!active) return;
        if (result.ok) setTasks(result.data.map(taskOption));
        else setError(result.error);
      } catch {
        if (active) setError("Không tải được công việc. Vui lòng thử lại.");
      } finally {
        if (active) setLoading(false);
      }
    }, 220);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);
  const options = selected && !tasks.some(row => row.value === selected.value) ? [selected, ...tasks] : tasks;
  return <TemplatePicker label={label} placeholder="Tìm công việc" value={selected ? [selected.value] : []}
    options={options} onSearchChange={setQuery} loading={loading} error={error} searchIcon
    onChange={([id]) => onSelect(options.find(row => row.value === id))} />;
}

export function PersonnelEditRelated({ profile, managers }: {
  profile: Record<string, unknown>; managers: EmployeeCreateData["managers"];
}) {
  const [rows, setRows] = useState(() => initialRows(profile));
  const nextKey = useRef(rows.length);
  const [tasks, setTasks] = useState<Record<string, Option>>({});
  const [initialTasks] = useState(() => [...new Set(rows.filter(row => row.kind === "task" && row.targetId).map(row => row.targetId))]);
  const [resolving, setResolving] = useState(Boolean(initialTasks.length));
  const [checked, setChecked] = useState(false);
  const people = managers.map(({ id, name, code, title }) => ({ value: id, label: name, description: [code, title].filter(Boolean).join(" · ") }));
  useEffect(() => {
    if (!initialTasks.length) return;
    let active = true;
    searchWorkflowOptions("task", "", initialTasks).then(result => {
      if (active && result.ok) setTasks(current => ({
        ...Object.fromEntries(result.data.map(task => [task.id, taskOption(task)])), ...current
      }));
    }).catch(() => undefined).finally(() => { if (active) setResolving(false); });
    return () => { active = false; };
  }, [initialTasks]);
  const update = (key: number, kind: string, targetId: string) =>
    setRows(current => current.map(row => row.key === key ? { key, kind, targetId } : row));
  const values = rows.filter(row => row.kind && (row.targetId || row.legacy))
    .map(({ kind, targetId }) => targetId ? { kind, targetId } : { kind });
  return <div className={css.list} onKeyDown={event => {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
  }}>
    <input type="hidden" name="relatedObjects" value={JSON.stringify(values)} />
    {rows.map(({ key, kind, targetId, legacy }, index) => {
      const task = kind === "task";
      const incomplete = Boolean(kind && !targetId && !legacy);
      const label = (task ? "Công việc" : "Nhân sự") + " liên quan " + (index + 1);
      const currentTask = targetId ? tasks[targetId] ?? { value: targetId, label: resolving ? "Đang tải…" : "Công việc không khả dụng" } : undefined;
      return <div key={key} className={css.row}>
        <div className={kind ? css.linked : css.empty} data-error={checked && incomplete}>
          <FormSelect className={css.kind} floating ariaLabel={`Loại đối tượng liên quan ${index + 1}`}
            menuLabel="Đối tượng liên quan" options={types} placeholder="Đối tượng liên quan" value={kind}
            onValueChange={value => { if (value !== kind) update(key, value, ""); }} />
          {kind && <div className={css.target}>
            {task ? <TaskPicker selected={currentTask} label={label} onSelect={item => {
              if (item) setTasks(current => ({ ...current, [item.value]: item }));
              update(key, kind, item?.value ?? "");
            }} /> : <TemplatePicker label={label} placeholder="Tìm nhân sự" searchIcon
              options={people} value={targetId ? [targetId] : []}
              onChange={([id]) => update(key, kind, id ?? "")} />}
            {incomplete && <input className="sr-only" aria-label={label} tabIndex={-1} required value="" onChange={() => {}}
              onFocus={event => event.currentTarget.parentElement?.querySelector("button")?.focus()}
              onInvalid={event => {
                setChecked(true);
                event.preventDefault();
              }} />}
          </div>}
        </div>
        {(kind || rows.length > 1) && <button className="personnel-create-row-remove" type="button"
          aria-label={`Xóa đối tượng liên quan ${index + 1}`} onClick={() => setRows(current => current.length === 1
            ? [{ key, kind: "", targetId: "" }] : current.filter(row => row.key !== key))}>
          <X size={16} aria-hidden="true" />
        </button>}
        {checked && incomplete && <span className={css.error} role="alert">{task ? "Vui lòng chọn công việc." : "Vui lòng chọn nhân sự."}</span>}
      </div>;
    })}
    <button type="button" className={css.add} aria-label="Thêm đối tượng liên quan" disabled={rows.length >= 100}
      onClick={() => {
        const key = nextKey.current++;
        setRows(current => [...current.filter(row => row.kind), { key, kind: "task", targetId: "" }]);
      }}>
      <Plus size={15} aria-hidden="true" />
    </button>
  </div>;
}
