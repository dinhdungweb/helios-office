"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CaretDown, MagnifyingGlass, X } from "@/lib/icons";
import { requestParticipantsAction } from "@/lib/request-actions";

type Option = { id: string; fullName: string; code?: string };
type Common = { label: string; exclude?: string[]; existing?: Option[]; disabled?: boolean };
type Props = Common & (
  | { multiple: true; variant?: "compact" | "dialog"; value: string[]; onChange: (value: string[]) => void }
  | { multiple?: false; value: string; onChange: (value: string) => void }
);

export function RequestPeopleSelect(props: Props) {
  const [people, setPeople] = useState<Option[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void requestParticipantsAction().then((result) => {
      if (!active) return;
      if (result.ok) setPeople(result.data);
      else setError(result.error);
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setError("Không tải được danh sách nhân sự.");
      setLoading(false);
    });
    return () => { active = false; };
  }, []);
  const options = new Map([...(props.existing ?? []), ...people].map((person) => [person.id, person]));
  if (props.multiple && props.variant) {
    return <CompactFollowers {...props} options={[...options.values()].filter((person) => !props.exclude?.includes(person.id))} loading={loading} error={error} />;
  }
  return (
    <label className="leave-field">
      <span>{props.label}</span>
      <select
        multiple={props.multiple}
        value={props.value}
        disabled={props.disabled || loading || Boolean(error)}
        onChange={(event) => {
          if (props.multiple) props.onChange(Array.from(event.currentTarget.selectedOptions, (option) => option.value));
          else props.onChange(event.currentTarget.value);
        }}
      >
        {!props.multiple ? <option value="">{loading ? "Đang tải…" : "Chọn nhân sự"}</option> : null}
        {[...options.values()].filter((person) => !props.exclude?.includes(person.id)).map((person) => (
          <option key={person.id} value={person.id}>{person.fullName}{person.code ? ` · ${person.code}` : ""}</option>
        ))}
      </select>
      {error ? <span role="alert">{error}</span> : null}
    </label>
  );
}

function CompactFollowers({ label, value, onChange, disabled, options, loading, error, variant }: {
  variant?: "compact" | "dialog";
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
  options: Option[];
  loading: boolean;
  error: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const inDialog = variant === "dialog";
  const search = query.trim().toLocaleLowerCase("vi");
  const matches = options.filter(({ fullName, code }) => `${fullName} ${code ?? ""}`.toLocaleLowerCase("vi").includes(search));

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener("pointerdown", closeOutside);
    return () => window.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  return (
    <div className="request-followers-picker leave-field request-outline-field" ref={container}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}>
      {!inDialog && <>
        <span>{label}</span>
        <button type="button" ref={trigger} className="leave-control" disabled={disabled || loading || Boolean(error)} aria-label={label}
          aria-expanded={open} aria-controls={menuId} onClick={() => { setOpen((current) => !current); setQuery(""); }}>
          <span>{loading ? "Đang tải…" : value.length ? `Đã chọn ${value.length} người` : "Chọn người theo dõi"}</span>
          <CaretDown size={16} aria-hidden="true" />
        </button>
      </>}
      <div className="request-followers-options" id={menuId} hidden={!inDialog && !open}>
        <div className="request-followers-search">
          <MagnifyingGlass size={16} aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo tên hoặc mã" aria-label="Tìm người theo dõi" />
        </div>
        {loading ? <p role="status">Đang tải…</p> : error ? null : matches.length ? matches.map((person) => (
          <label key={person.id} className="request-followers-option">
            <input type="checkbox" checked={value.includes(person.id)} disabled={disabled} onChange={(event) =>
              onChange(event.target.checked ? [...value, person.id] : value.filter((id) => id !== person.id))
            } />
            <span>{person.fullName}{person.code ? ` · ${person.code}` : ""}</span>
          </label>
        )) : <p className="request-followers-option">Không tìm thấy nhân viên.</p>}
      </div>
      {value.length > 0 && (
        <ul className="request-target-list">
          {options.filter((person) => value.includes(person.id)).map((person) => (
            <li key={person.id}>
              <button className="secondary-button" type="button" disabled={disabled} aria-label={`Bỏ theo dõi ${person.fullName}`} onClick={() => onChange(value.filter((id) => id !== person.id))}>
                {person.fullName} <X size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
