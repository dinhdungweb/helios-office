"use client";

import Link from "next/link";
import { useAttendanceRequest } from "./attendance-request-context";
import { useRequestNavigation } from "./request-navigation";
import { useEffect, useId, useRef, useState } from "react";
import { CaretDown, Plus, X } from "@/lib/icons";
import { readRequestRelationsAction, requestFormFieldsAction, searchRequestRelationsAction } from "@/lib/request-actions";
import type { RequestFormField, RequestRelatedItem, StoredRequestExtras } from "@/lib/request-format";
import { CollapseButton } from "./collapse-button";
import { RequestDateField } from "./request-date-time-fields";
import { RequestSelectField } from "./request-fields";

export function useRequestExtras(type: string, previous?: StoredRequestExtras) {
  const [definitions, setDefinitions] = useState<RequestFormField[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>(() => Object.fromEntries((previous?.fields ?? []).map(({ key, value }) => [key, value])));
  const [relatedRequestIds, setRelatedRequestIds] = useState(previous?.relatedRequestIds ?? []);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    let active = true;
    requestFormFieldsAction(type).then((result) => {
      if (!active) return;
      if (result.ok) {
        setDefinitions(result.data.fields);
        setCanManage(result.data.canManage);
      }
      else setLoadError(result.error);
    });
    return () => { active = false; };
  }, [type]);
  return { type, definitions, canManage, fields, setFields, relatedRequestIds, setRelatedRequestIds, loadError };
}

export function RequestExtrasFields({
  id, extras, disabled
}: {
  id?: string;
  extras: ReturnType<typeof useRequestExtras>;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState<RequestRelatedItem[]>([]);
  const [names, setNames] = useState<Record<string, RequestRelatedItem>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const labelId = useId();
  const calendar = useAttendanceRequest();
  const showRelations = !calendar || (extras.type !== "shift_change" && extras.type !== "work_regime");
  const pickerId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const { relatedRequestIds } = extras;

  useEffect(() => {
    if (!relatedRequestIds.length) return;
    let active = true;
    readRequestRelationsAction(relatedRequestIds).then((resolved) => {
      if (active) setNames((current) => ({ ...current, ...Object.fromEntries(resolved.map((item) => [item.id, item])) }));
    });
    return () => { active = false; };
  }, [relatedRequestIds]);

  useEffect(() => {
    if (!open) return;
    searchInput.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const wait = window.setTimeout(async () => {
      const result = await searchRequestRelationsAction(search);
      if (!active) return;
      setMatches(result.ok ? result.data.items.filter((item) => item.id !== id) : []);
      setError(result.ok ? "" : result.error);
      setLoading(false);
    }, 200);
    return () => { active = false; window.clearTimeout(wait); };
  }, [open, search, id]);

  return (
    <>
      {extras.loadError && <p className="leave-preview-error" role="alert">{extras.loadError}</p>}
      {extras.definitions.length > 0 && (
        <section className="leave-create-section leave-create-section--compact" aria-label="Trường tùy biến">
          <header className="leave-create-section-header"><CollapseButton className="leave-create-collapse" label="Trường tùy biến" /><h2>Trường tùy biến</h2></header>
          {extras.definitions.map(({ key, label, kind, required, options }) => {
            const value = extras.fields[key] ?? "";
            const update = (value: string) => extras.setFields((current) => ({ ...current, [key]: value }));
            if (kind === "date") return <RequestDateField key={key} label={label} required={required} value={value} onValueChange={update} />;
            if (kind === "choice") return <RequestSelectField key={key} label={label} required={required} disabled={disabled} value={value} onValueChange={update} placeholder="Chọn giá trị" options={options.map((item) => ({ value: item, label: item }))} />;
            return (
              <label key={key} className="leave-field request-outline-field">
                <span>{label}{required && <> <strong>*</strong></>}</span>
                <input value={value} type={kind === "number" ? "number" : "text"} step={kind === "number" ? "any" : undefined} required={required} maxLength={1000} disabled={disabled} onChange={(event) => update(event.currentTarget.value)} />
              </label>
            );
          })}
        </section>
      )}
      {extras.canManage && !calendar && (
        <Link className="request-settings-link" href={{ pathname: "/user/requests/settings/form-fields", query: { type: extras.type } }}>Cấu hình trường đơn</Link>
      )}
      {showRelations && <section className="leave-create-section leave-create-section--compact" aria-labelledby={labelId}>
        <header className="leave-create-section-header">
          <CollapseButton className="leave-create-collapse" label="Đối tượng liên quan" />
          <h2 id={labelId}>Đối tượng liên quan</h2>
        </header>
        <div className="request-related-picker">
          <button ref={trigger} className={`leave-control request-related-trigger${open ? " is-open" : ""}`} type="button"
            aria-expanded={open} aria-controls={open ? pickerId : undefined} disabled={disabled} onClick={() => {
              if (!open) setLoading(true);
              setOpen(!open);
            }}>
            <span>Đối tượng liên quan</span>
            <CaretDown size={16} aria-hidden="true" />
          </button>
          {open && (
            <section id={pickerId} className="request-related-panel" aria-label="Tìm đơn từ liên quan" onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                setOpen(false);
                trigger.current?.focus();
              }
            }}>
              <label className="leave-field">
                <span>Tìm đơn từ</span>
                <input ref={searchInput} value={search} placeholder="Tìm theo mã hoặc tên đơn của bạn" maxLength={120}
                  onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
                  onChange={(event) => { setLoading(true); setSearch(event.currentTarget.value); }} />
              </label>
              {loading ? <p role="status">Đang tìm đơn…</p> : error ? <p role="alert">{error}</p> : (
                <div className="request-target-results request-related-results">
                  {matches.filter((item) => !relatedRequestIds.includes(item.id)).map((item) => (
                    <button type="button" className="leave-reason-option" key={item.id} disabled={disabled || relatedRequestIds.length >= 10} onClick={() => {
                      setNames((current) => ({ ...current, [item.id]: item }));
                      extras.setRelatedRequestIds((current) => [...current, item.id]);
                      searchInput.current?.focus();
                    }}>{item.code} · {item.title}</button>
                  ))}
                  {matches.every((item) => relatedRequestIds.includes(item.id)) && <p>Không tìm thấy đơn phù hợp.</p>}
                </div>
              )}
            </section>
          )}
          {relatedRequestIds.length > 0 && (
            <ul className="leave-files" aria-label="Đơn đã liên kết">
              {relatedRequestIds.map((itemId) => (
                <li key={itemId}>
                  <span>{names[itemId] ? `${names[itemId].code} · ${names[itemId].title}` : "Đơn đã liên kết"}</span>
                  <button className="secondary-button" type="button" disabled={disabled} onClick={() => {
                    extras.setRelatedRequestIds((current) => current.filter((currentId) => currentId !== itemId));
                    trigger.current?.focus();
                  }} aria-label={`Bỏ liên kết ${names[itemId]?.code ?? "đơn từ"}`}><X size={16} aria-hidden="true" /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="button" className="leave-add-time" aria-label="Thêm đối tượng liên quan" disabled={disabled || relatedRequestIds.length >= 10} onClick={() => {
          if (open) searchInput.current?.focus();
          else { setLoading(true); setOpen(true); }
        }}><Plus size={18} aria-hidden="true" /></button>
      </section>}
    </>
  );
}

export function RequestExtrasDetail({ details }: { details: StoredRequestExtras }) {
  const { detailUrl } = useRequestNavigation();
  const [related, setRelated] = useState<RequestRelatedItem[]>([]);
  useEffect(() => {
    if (!details.relatedRequestIds.length) return;
    let active = true;
    readRequestRelationsAction(details.relatedRequestIds).then((items) => { if (active) setRelated(items); });
    return () => { active = false; };
  }, [details.relatedRequestIds]);
  return (
    <>
      {details.fields.map(({ key, label, value }) => (
        <div className="request-field request-field--full" key={key}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
      {related.length > 0 && (
        <div className="request-field request-field--full">
          <dt>Đối tượng liên quan</dt>
          <dd><ul>{related.map((item) => (
            <li key={item.id}><Link href={detailUrl(item.id)}>{item.code} · {item.title}</Link></li>
          ))}</ul></dd>
        </div>
      )}
    </>
  );
}
