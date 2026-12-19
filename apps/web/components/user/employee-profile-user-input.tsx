"use client";

import { useEffect, useId, useRef, useState } from "react";
import { bindAssignmentPickerDismissal } from "@/components/hcns/assignment-picker-dismissal";
import { useFloatingMenu } from "@/components/ui/form-controls";
import { searchEmployeeFieldReferences } from "@/lib/employee-field-actions";
import { employeeFieldMany, type EmployeeFieldDefinition } from "@/lib/employee-fields";
import { MagnifyingGlass, X } from "@/lib/icons";
import css from "./employee-custom-create-fields.module.css";

type Person = { id: string; name: string };

export function EmployeeProfileUserInput({field, value, onChange, disabled, labels, inRow}: {
  field: EmployeeFieldDefinition;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled: boolean;
  labels: Record<string,string>;
  inRow: boolean;
}) {
  const many = employeeFieldMany(field);
  const selected = (Array.isArray(value) ? value : value ? [value] : []).map(String);
  const [known, setKnown] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState(-1);
  const control = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const listId = useId();
  const personName = (id:string) => known[id] ?? labels["user:" + id];
  const missing = selected.filter(id => !personName(id)).join(",");
  const expanded = open && !disabled;
  useFloatingMenu(expanded, control, menu);

  useEffect(() => {
    if (!missing) return;
    let alive = true;
    const ids = missing.split(",");
    void searchEmployeeFieldReferences("user", "", ids).then(result => {
      if (!alive) return;
      const names = new Map(result.ok ? result.data.map(p => [p.id,p.name]) : []);
      setKnown(current => ({ ...current, ...Object.fromEntries(ids.map(id =>
        [id,names.get(id) ?? (result.ok ? "Không còn truy cập được" : "Không tải được tên")])) }));
    });
    return () => { alive = false; };
  }, [missing]);

  function close() {
    setOpen(false);
    setQuery("");
    setActive(-1);
  }
  useEffect(() => {
    if (expanded && control.current) return bindAssignmentPickerDismissal(
      document, control.current, close, () => input.current?.focus()
    );
  }, [expanded]);
  useEffect(() => {
    if (!expanded) return;
    let alive = true;
    const timer = setTimeout(async () => {
      const result = await searchEmployeeFieldReferences("user", query.trim());
      if (!alive) return;
      setLoading(false);
      if (!result.ok) { setError(result.error); return; }
      setPeople(result.data);
    }, 200);
    return () => { alive = false; clearTimeout(timer); };
  }, [expanded, query]);

  function search(text: string) {
    if (expanded && query === text) return;
    setActive(-1);
    setLoading(true);
    setError("");
    setPeople([]);
    setQuery(text);
    setOpen(true);
  }
  function remove(id: string) {
    onChange(many ? selected.filter(key => key !== id) : null);
    input.current?.focus();
  }
  function choose(person: Person) {
    setKnown(current => ({...current, [person.id]: person.name}));
    if (many && selected.includes(person.id)) remove(person.id);
    else onChange(many ? [...selected,person.id] : person.id);
    if (many) { search(""); input.current?.focus(); }
    else { close(); input.current?.blur(); }
  }

  return <div ref={control} className={css.people}>
    <div className={css.searchControl}>
      {!inRow && <label htmlFor={listId} data-raised={expanded || !!selected.length}>
        {field.name}{field.required && " *"}
      </label>}
      {selected.map(id => <span key={id} className={many ? css.chip : css.person}>
        <span title={personName(id)}>{personName(id) ?? "Đang tải…"}</span>
        <button type="button" disabled={disabled} aria-label={"Bỏ " + (personName(id) ?? field.name)}
          onClick={() => remove(id)}><X size={14}/></button>
      </span>)}
      <input id={listId} ref={input} role="combobox" autoComplete="off" aria-label={field.name}
        aria-expanded={expanded} aria-autocomplete="list" aria-controls={expanded ? listId+"-options" : undefined}
        aria-activedescendant={active >= 0 ? listId+"-"+active : undefined}
        placeholder={expanded ? "Tìm kiếm" : inRow && !selected.length ? field.placeholder : ""}
        value={query} disabled={disabled}
        onFocus={() => search("")} onClick={() => search(query)}
        onChange={event => search(event.target.value)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") {
            event.preventDefault();
            if (people[active]) choose(people[active]);
            else if (people.length === 1) choose(people[0]);
            return;
          }
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          if (!expanded) { search(""); return; }
          if (!people.length) return;
          const next = event.key === "ArrowDown" ? (active+1)%people.length : (active<=0 ? people.length-1 : active-1);
          setActive(next);
          menu.current?.children[next]?.scrollIntoView({block:"nearest"});
        }}/>
      <button type="button" disabled={disabled} aria-label={"Tìm " + field.name.toLocaleLowerCase("vi")}
        onClick={() => { input.current?.focus(); search(query); }}><MagnifyingGlass size={16}/></button>
    </div>
    {expanded && <div ref={menu} id={listId+"-options"} className={css.peopleMenu}
      role="listbox" aria-label={field.name} aria-busy={loading} aria-multiselectable={many}>
      {loading || error || !people.length
        ? <div role={error ? "alert" : "status"}>{loading ? "Đang tìm kiếm…" : error || "Không tìm thấy dữ liệu phù hợp."}</div>
        : people.map((person,index) => <button type="button" key={person.id} id={listId+"-"+index}
            role="option" aria-selected={selected.includes(person.id)} data-active={active === index}
            tabIndex={-1} onMouseDown={event => event.preventDefault()} onClick={() => choose(person)}>
            {person.name}
          </button>)}
    </div>}
  </div>;
}
