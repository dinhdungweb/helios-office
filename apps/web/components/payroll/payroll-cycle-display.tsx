"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, IconButton, ModalDialog, ToolbarActions } from "@/components/ui/primitives";
import { X } from "@/lib/icons";
import { payrollDetailTabs } from "@/lib/payroll-cycle";
import styles from "./payroll-detail.module.css";

const menuLabels = {
  lock: "Chốt/Bỏ chốt", recalculate: "Tính lại", members: "Lịch sử cập nhật nhân sự",
  forms: "Biểu mẫu", rename: "Sửa", columns: "Cấu hình cột", documents: "Thêm tài liệu",
  delete: "Xóa", copy: "Nhân bản", activity: "Lịch sử hoạt động", layout: "Sắp xếp bố cục"
};
export type PayrollDetailAction = keyof typeof menuLabels;
type Tab = typeof payrollDetailTabs[number]["value"];
type Display = { tabs: Tab[]; sections: PayrollDetailAction[][] };
const defaults: Display = {
  tabs: payrollDetailTabs.map(({ value }) => value),
  sections: [
    ["lock", "recalculate", "members", "forms", "rename"], ["columns"], ["documents"],
    ["delete", "copy", "activity"], ["layout"]
  ]
};
const endpoint = "/api/user-preferences/payroll.detail.display";

function normalize(value: unknown): Display {
  if (!value || typeof value !== "object") return defaults;
  const { tabs, sections } = value as { tabs?: unknown; sections?: unknown };
  const order = Array.isArray(tabs) ? tabs.filter((tab): tab is Tab => defaults.tabs.includes(tab)) : [];
  const used = new Set<PayrollDetailAction>();
  return {
    tabs: [...new Set([...order, ...defaults.tabs])],
    sections: Array.isArray(sections) ? sections.slice(0, 12).flatMap((section) => {
      if (!Array.isArray(section)) return [];
      const actions = section.filter((key): key is PayrollDetailAction => {
        if (typeof key !== "string" || !Object.hasOwn(menuLabels, key) || used.has(key as PayrollDetailAction)) return false;
        used.add(key as PayrollDetailAction);
        return true;
      });
      return actions.length ? [actions] : [];
    }) : defaults.sections
  };
}

export function usePayrollCycleDisplay() {
  const [display, setDisplay] = useState<Display>(defaults);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(endpoint, { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (!response.ok) return;
      setDisplay(normalize((await response.json()).value));
      setReady(true);
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  async function save(value: Display) {
    const next = normalize(value);
    const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: next }) });
    if (!response.ok) throw new Error("Không lưu được bố cục.");
    setDisplay(next);
  }
  return { ...display, ready, save };
}

function move<T>(values: T[], from: number, to: number) {
  if (to < 0 || to >= values.length || from === to) return values;
  const next = values.slice();
  const [value] = next.splice(from, 1);
  next.splice(to, 0, value);
  return next;
}

export function PayrollCycleDisplayEditor({ kind, display, onClose }: {
  kind: "layout" | "customize"; display: ReturnType<typeof usePayrollCycleDisplay>; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dragged = useRef<{ section: number; index: number } | null>(null);
  const [tabs, setTabs] = useState(display.tabs);
  const [sections, setSections] = useState(display.sections);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const layout = kind === "layout";
  const unused = (Object.keys(menuLabels) as PayrollDetailAction[]).filter((key) => !sections.flat().includes(key));

  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.querySelector<HTMLButtonElement>("header button")?.focus();
  }, []);

  function moveAction(section: number, index: number, toSection: number, toIndex: number) {
    if (section === toSection) {
      setSections(sections.map((items, i) => i === section ? move(items, index, toIndex) : items));
      return;
    }
    setSections(sections.map((items, i) => i === section ? items.filter((_, j) => j !== index)
      : i === toSection ? [...items.slice(0, toIndex), sections[section][index], ...items.slice(toIndex)] : items));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await display.save(layout ? { tabs, sections: display.sections } : { tabs: display.tabs, sections });
      dialog.current?.close();
    } catch {
      setError("Không lưu được bố cục. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return <ModalDialog ref={dialog} className={styles.cycleHistoryDialog}
    title={layout ? "Sắp xếp bố cục" : "Tùy chỉnh tác vụ chi tiết Bảng lương"} onClose={onClose}
    onCloseRequest={() => { if (!busy) dialog.current?.close(); }} onCancel={(event) => { if (busy) event.preventDefault(); }}>
    <form className={styles.displayForm} onSubmit={save}>
      <div className={styles.displayBody}>
        {layout ? <ol className={styles.displayOrder} aria-label="Thứ tự tab">
          {tabs.map((tab, index) => {
            const name = payrollDetailTabs.find(({ value }) => value === tab)?.name;
            return <li key={tab} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
              event.preventDefault();
              if (dragged.current) setTabs(move(tabs, dragged.current.index, index));
              dragged.current = null;
            }}>
              <button type="button" draggable aria-label={`Di chuyển tab ${name}`} title="Kéo thả hoặc dùng phím mũi tên"
                onDragStart={(event) => { dragged.current = { section: 0, index }; event.dataTransfer.setData("text/plain", tab); }}
                onDragEnd={() => { dragged.current = null; }}
                onKeyDown={(event) => {
                  const direction = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
                  if (!direction) return;
                  event.preventDefault();
                  setTabs(move(tabs, index, index + direction));
                }}>⠿</button>{name}
            </li>;
          })}
        </ol> : sections.map((actions, section) => <section className={styles.displayGroup} key={section}
          onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
            event.preventDefault();
            const from = dragged.current;
            if (from?.index === -1) setSections(move(sections, from.section, section));
            else if (from) moveAction(from.section, from.index, section, actions.length);
            dragged.current = null;
          }}>
          <header>
            <button type="button" draggable aria-label={`Di chuyển nhóm ${section + 1}`}
              onDragStart={(event) => { dragged.current = { section, index: -1 }; event.dataTransfer.setData("text/plain", String(section)); }}
              onDragEnd={() => { dragged.current = null; }}
              onKeyDown={(event) => {
                const direction = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
                if (!direction) return;
                event.preventDefault();
                setSections(move(sections, section, section + direction));
              }}>⠿</button>
            <span>Section {section + 1}</span>
            {unused.length > 0 && <FormSelect key={unused.join(",")} ariaLabel={`Thêm tác vụ vào nhóm ${section + 1}`}
              placeholder="+ Tác vụ" menuLabel="Tác vụ có thể thêm" floating
              options={unused.map((key) => ({ value: key, label: menuLabels[key] }))}
              onValueChange={(value) => {
                const key = value as PayrollDetailAction;
                if (unused.includes(key)) setSections(sections.map((items, i) => i === section ? [...items, key] : items));
              }} />}
            <IconButton label={`Xóa nhóm ${section + 1}`} onClick={() => setSections(sections.filter((_, i) => i !== section))}>
              <X size={15} aria-hidden="true" />
            </IconButton>
          </header>
          <ol className={styles.displayOrder}>
            {actions.map((key, index) => <li key={key} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
              const from = dragged.current;
              if (!from || from.index < 0) return;
              event.preventDefault();
              event.stopPropagation();
              moveAction(from.section, from.index, section, index);
              dragged.current = null;
            }}>
              <button type="button" draggable aria-label={`Di chuyển ${menuLabels[key]}`} title="Kéo thả hoặc dùng phím mũi tên"
                onDragStart={(event) => { dragged.current = { section, index }; event.dataTransfer.setData("text/plain", key); }}
                onDragEnd={() => { dragged.current = null; }}
                onKeyDown={(event) => {
                  const direction = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
                  if (!direction) return;
                  event.preventDefault();
                  moveAction(section, index, section, index + direction);
                }}>⠿</button>
              <span>{menuLabels[key]}</span>
              <IconButton label={`Ẩn ${menuLabels[key]}`} onClick={() => setSections(sections.map((items, i) =>
                i === section ? items.filter((item) => item !== key) : items))}><X size={15} aria-hidden="true" /></IconButton>
            </li>)}
          </ol>
        </section>)}
        {!layout && sections.length < 12 && <Button onClick={() => setSections([...sections, []])}>Thêm nhóm</Button>}
        {error && <p className={styles.actionError} role="alert">{error}</p>}
      </div>
      <ToolbarActions className={styles.displayFooter}>
        <Button disabled={busy} onClick={() => layout ? setTabs(defaults.tabs) : setSections(defaults.sections)}>Mặc định</Button>
        <Button type="submit" variant="primary" isLoading={busy}>Cập nhật</Button>
      </ToolbarActions>
    </form>
  </ModalDialog>;
}
