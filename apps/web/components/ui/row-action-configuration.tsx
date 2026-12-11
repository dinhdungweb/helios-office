"use client";
import {useEffect, useRef, useState, type ComponentType} from "react";
import {ModalDialog} from "./primitives";
import {X} from "@/lib/icons";
import styles from "./row-action-configuration.module.css";

type Definition = {label: string; Icon: ComponentType<{size?: number}>};
export function RowActionConfiguration<T extends string>({title, groups, defaults, actions, endpoint, onClose, onDone}: {
  title: string; groups: T[][]; defaults: T[][]; actions: Record<T, Definition>; endpoint: string;
  onClose: () => void; onDone: (value: T[][]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<T[][]>(() => groups.map(group => [...group]));
  const [adding, setAdding] = useState<number | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const drag = useRef<{section: number; action?: T} | null>(null);
  useEffect(() => {dialog.current?.showModal();}, []);
  const remaining = (Object.keys(actions) as T[]).filter(action => !draft.flat().includes(action));
  const move = (section: number, index?: number) => {
    const source = drag.current;
    if (!source) return;
    setDraft(previous => {
      if (source.action) {
        const next = previous.map(group => group.filter(action => action !== source.action));
        next[section].splice(index ?? next[section].length, 0, source.action);
        return next;
      }
      const next = previous.map(group => [...group]), [item] = next.splice(source.section, 1);
      next.splice(section, 0, item);
      return next;
    });
    drag.current = null;
  };
  const save = async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch(endpoint, {method: "PATCH", headers: {"Content-Type": "application/json"}, body: JSON.stringify({value: draft})});
      if (!response.ok) throw new Error();
      onDone(draft); onClose();
    } catch {setError("Không lưu được tùy chỉnh. Thử lại.");}
    finally {setBusy(false);}
  };
  return <ModalDialog ref={dialog} className={styles.dialog} title={title} onCancel={event => {event.preventDefault(); if (adding !== null) setAdding(null); else if (!busy) onClose();}} onCloseRequest={() => {if (!busy) onClose();}}>
    <fieldset disabled={busy} className={styles.sections}>
      {draft.map((section, si) => <section className={styles.section} key={si} onDragOver={event => event.preventDefault()} onDrop={event => {event.preventDefault(); event.stopPropagation(); move(si);}}>
        <header draggable onDragStart={() => {drag.current = {section: si};}}>
          <span aria-hidden="true" className={styles.handle}>⠿</span><span>Section {si + 1}</span>
          <button type="button" onClick={() => setAdding(si)}>+ TÁC VỤ</button>
          <button type="button" aria-label={`Xóa Section ${si + 1}`} onClick={() => {setDraft(previous => previous.filter((_, i) => i !== si)); setAdding(null);}}><X size={16}/></button>
        </header>
        <div>{section.map((action, ai) => {
          const {label, Icon} = actions[action];
          return <div className={styles.row} tabIndex={0} key={action} draggable aria-label={`${label}. Alt và mũi tên lên/xuống để sắp xếp, Delete để ẩn.`}
            onDragStart={event => {event.stopPropagation(); drag.current = {section: si, action};}}
            onDragOver={event => event.preventDefault()} onDrop={event => {event.preventDefault(); event.stopPropagation(); move(si, ai);}}
            onKeyDown={event => {
              if (event.key === "Delete") {event.preventDefault(); setDraft(previous => previous.map(group => group.filter(value => value !== action)));}
              if (event.altKey && ["ArrowUp", "ArrowDown"].includes(event.key)) {
                event.preventDefault(); const target = ai + (event.key === "ArrowUp" ? -1 : 1);
                drag.current = {section: si, action};
                if (target >= 0 && target < section.length) move(si, target);
                else if (target < 0 && si > 0) move(si - 1);
                else if (target >= section.length && si < draft.length - 1) move(si + 1, 0);
              }
            }}><span aria-hidden="true" className={styles.handle}>⠿</span><Icon size={17}/><span>{label}</span><button type="button" className={styles.remove} aria-label={`Ẩn tác vụ ${label}`} onClick={() => setDraft(previous => previous.map(group => group.filter(value => value !== action)))}><X size={14}/></button></div>;
        })}</div>
      </section>)}
      <button type="button" className={styles.add} disabled={draft.length >= 8} onClick={() => setDraft(previous => [...previous, []])}>+ TẠO SECTION MỚI</button>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </fieldset>
    <footer className={styles.footer}><button className={styles.reset} type="button" disabled={busy} onClick={() => {setDraft(defaults.map(group => [...group])); setAdding(null);}}>MẶC ĐỊNH</button><button className="primary-button" type="button" disabled={busy} onClick={() => void save()}>{busy ? "ĐANG LƯU..." : "CẬP NHẬT"}</button></footer>
    {adding !== null && <aside className={styles.available} aria-label="Tác vụ chưa hiển thị"><header><span>Tác vụ chưa hiển thị</span><button type="button" className="icon-button" aria-label="Đóng tác vụ chưa hiển thị" onClick={() => setAdding(null)}><X size={17}/></button></header>{remaining.length ? remaining.map(action => {const {label, Icon} = actions[action]; return <button key={action} type="button" onClick={() => {setDraft(previous => previous.map((group, i) => i === adding ? [...group, action] : group)); setAdding(null);}}><Icon size={17}/>{label}</button>;}) : <p>Tất cả tác vụ đã được sắp xếp.</p>}</aside>}
  </ModalDialog>;
}
