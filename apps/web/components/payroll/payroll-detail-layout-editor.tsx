"use client";

import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { FormInput, IconButton } from "@/components/ui/primitives";
import { ArrowSquareOut, Columns, Copy, GearSix, ListNumbers, PencilSimple, Plus, PlusCircle, Reload, Trash, X } from "@/lib/icons";
import { changeDetailLayout, detailLayout, emptyDetailTab, maxDetailTabs, mobileWidgets, moveDetailWidget, payrollDetailLayouts, payrollDetailTabDefaults,
  type PayrollDetailTab, type PayrollRecordKind } from "@/lib/payroll-detail-layout";
import type { PayrollDetailWidgets } from "./payroll-detail-shell";
import styles from "./payroll-detail.module.css";

type Panel = "widget" | "layout" | "mobile";
type Position = { zone: number; index: number };

export function PayrollDetailLayoutEditor({ kind, tabs, current, widgets, onSaved, onClose }: {
  kind: PayrollRecordKind; tabs: PayrollDetailTab[]; current: number; widgets: PayrollDetailWidgets;
  onSaved: (tabs: PayrollDetailTab[]) => void; onClose: () => void;
}) {
  const [draft, setDraft] = useState(tabs);
  const [active, setActive] = useState(current);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [menu, setMenu] = useState<Position | null>(null);
  const [moving, setMoving] = useState<Position | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dragged = useRef<Position | null>(null);
  const draggedOrder = useRef<number | null>(null);
  const tab = draft[active];
  const layout = detailLayout(tab.layout);
  const used = tab.zones.flat();
  const order = mobileWidgets(tab);

  function update(next: PayrollDetailTab) {
    setDraft(draft.map((item, index) => index === active ? next : item));
    setMenu(null);
    setMoving(null);
  }

  function editZone(zone: number, change: (widgets: string[]) => string[]) {
    update({ ...tab, zones: tab.zones.map((items, index) => index === zone ? change(items) : items) });
  }

  function select(index: number) {
    setActive(index);
    setMenu(null);
    setMoving(null);
    setRenaming(false);
  }

  function reorder(from: number, to: number) {
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    next.splice(to, 0, ...next.splice(from, 1));
    update({ ...tab, mobile: next });
  }

  function drop(event: DragEvent, zone: number, index?: number) {
    event.preventDefault();
    event.stopPropagation();
    const from = dragged.current;
    dragged.current = null;
    if (from) update(moveDetailWidget(tab, from, { zone, index }));
  }

  async function save() {
    if (busy) return;
    if (draft.some(({ name }) => !name.trim())) { setError("Nhập tên cho từng tab."); return; }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/user-preferences/payroll.${kind}.detail-layout`, { method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: draft }) });
      if (!response.ok) throw new Error();
      onSaved(draft);
      onClose();
    } catch {
      setError("Không lưu được bố cục. Vui lòng thử lại.");
      setBusy(false);
    }
  }

  function zoneBox(zone: number, small = false): ReactNode {
    return <div key={zone} className={styles.editZone} data-small={small || undefined} onDragOver={(event) => event.preventDefault()} onDrop={(event) => drop(event, zone)}>
      {tab.zones[zone].map((widget, index) => <div key={index} className={styles.editWidget} draggable data-moving={moving?.zone === zone && moving.index === index || undefined}
        onDragStart={(event) => { dragged.current = { zone, index }; event.dataTransfer.setData("text/plain", widget); }}
        onDragEnd={() => { dragged.current = null; }} onDragOver={(event) => event.preventDefault()} onDrop={(event) => drop(event, zone, index)}>
        <div inert>{widgets[widget].content}</div>
        <div className={styles.widgetTools}>
          <IconButton label={`Cài đặt widget ${widgets[widget].title}`} aria-expanded={menu?.zone === zone && menu.index === index}
            onClick={() => setMenu(menu?.zone === zone && menu.index === index ? null : { zone, index })}><GearSix size={16} aria-hidden="true" /></IconButton>
          {menu?.zone === zone && menu.index === index && <div className={`${styles.actionMenu} ${styles.actionGroup}`} role="group" aria-label={`Widget ${widgets[widget].title}`}>
            <button type="button" onClick={() => { setMoving(menu); setMenu(null); }}><ArrowSquareOut size={16} aria-hidden="true" /> Di chuyển</button>
            <button type="button" onClick={() => editZone(zone, (items) => [...items.slice(0, index + 1), widget, ...items.slice(index + 1)])}><Copy size={16} aria-hidden="true" /> Nhân bản</button>
            <button type="button" onClick={() => editZone(zone, (items) => items.filter((_, position) => position !== index))}><Trash size={16} aria-hidden="true" /> Xoá</button>
          </div>}
        </div>
      </div>)}
      {moving && <button type="button" className={styles.dropHere} onClick={() => update(moveDetailWidget(tab, moving, { zone }))}>Đặt vào đây</button>}
    </div>;
  }

  const cells = (zones: number[]) => zones.length > 0 && <div className={styles.boardCells}>{zones.map((zone) => zoneBox(zone, true))}</div>;
  const tool = (name: Panel, label: string, icon: ReactNode) => <IconButton label={label} title={label} aria-expanded={panel === name}
    onClick={() => setPanel(panel === name ? null : name)}>{icon}</IconButton>;

  return <div onKeyDown={(event) => { if (event.key === "Escape") { setPanel(null); setMenu(null); setMoving(null); } }}>
    <div className={styles.detailBar}>
      {draft.map((item, index) => index === active && renaming
        ? <FormInput key={index} autoFocus aria-label="Tên tab" className={styles.tabName} value={item.name} maxLength={60} onBlur={() => setRenaming(false)}
          onChange={(event) => { const name = event.target.value; setDraft(draft.map((value, position) => position === index ? { ...value, name } : value)); }}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setRenaming(false); } }} />
        : <span key={index} className={styles.editTab} data-active={index === active || undefined}>
          <button type="button" aria-current={index === active ? "page" : undefined} onClick={() => select(index)}>{item.name || "Tab"}</button>
          {index === active && <IconButton label={`Đổi tên tab ${item.name}`} onClick={() => setRenaming(true)}><PencilSimple size={15} aria-hidden="true" /></IconButton>}
          {index === active && draft.length > 1 && <IconButton label={`Xóa tab ${item.name}`} onClick={() => { setDraft(draft.filter((_, position) => position !== index)); select(0); }}><X size={14} aria-hidden="true" /></IconButton>}
        </span>)}
      <div className={`${styles.detailActions} ${styles.layoutTools}`}>
        <button type="button" className={styles.addWidget} aria-expanded={panel === "widget"} onClick={() => setPanel(panel === "widget" ? null : "widget")}><PlusCircle size={16} aria-hidden="true" /> Widget</button>
        {tool("layout", "Layout", <Columns size={17} aria-hidden="true" />)}
        {tool("mobile", "Sắp xếp", <ListNumbers size={17} aria-hidden="true" />)}
        <IconButton label="Thêm tab" title="Thêm tab" disabled={draft.length >= maxDetailTabs} onClick={() => {
          setDraft([...draft, emptyDetailTab(`Tab ${draft.length + 1}`)]);
          select(draft.length);
          setRenaming(true);
        }}><Plus size={17} aria-hidden="true" /></IconButton>
        <IconButton label="Mặc định" title="Mặc định" onClick={() => { setDraft(payrollDetailTabDefaults[kind]); select(0); setPanel(null); }}><Reload size={17} aria-hidden="true" /></IconButton>
        <IconButton label="Lưu và thoát" title="Lưu và thoát" disabled={busy} onClick={() => void save()}><ArrowSquareOut size={17} aria-hidden="true" /></IconButton>
        <IconButton label="Thoát không lưu" title="Thoát không lưu" disabled={busy} onClick={onClose}><X size={17} aria-hidden="true" /></IconButton>
        {panel === "widget" && <section className={styles.layoutPanel} aria-label="Thêm widget">
          <header><strong>Thêm widget</strong><IconButton label="Đóng" onClick={() => setPanel(null)}><X size={16} aria-hidden="true" /></IconButton></header>
          <h3>Widget hệ thống</h3>
          <ul>{Object.entries(widgets).map(([id, { title }]) => <li key={id}><span>{title}<small>1, 2, 3 cột</small></span>
            <button type="button" className="secondary-button" disabled={used.includes(id)}
              onClick={() => editZone(layout.columns[0].main, (items) => [...items, id])}>{used.includes(id) ? "ĐÃ THÊM" : "THÊM"}</button></li>)}</ul>
        </section>}
        {panel === "layout" && <section className={`${styles.layoutPanel} ${styles.layoutChoices}`} aria-label="Layout">
          {payrollDetailLayouts.map(({ id, label, top, columns }) => <button type="button" key={id} aria-pressed={id === tab.layout} onClick={() => { update(changeDetailLayout(tab, id)); setPanel(null); }}>
            <span className={styles.layoutSketch} aria-hidden="true">
              {top > 0 && <span>{Array.from({ length: top }, (_, index) => <i key={index} />)}</span>}
              <span>{columns.map(({ width, small }, index) => <b key={index} style={{ flex: width }}>
                {small > 0 && <span>{Array.from({ length: small }, (_, cell) => <i key={cell} />)}</span>}<i /></b>)}</span>
            </span>{label}</button>)}
        </section>}
        {panel === "mobile" && <section className={styles.layoutPanel} aria-label="Sắp xếp thứ tự trên mobile">
          <header><strong>Sắp xếp thứ tự trên mobile</strong></header>
          <ol className={styles.displayOrder}>{order.map((widget, index) => <li key={widget} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
            event.preventDefault();
            if (draggedOrder.current !== null) reorder(draggedOrder.current, index);
            draggedOrder.current = null;
          }}>
            <button type="button" draggable aria-label={`Di chuyển ${widgets[widget].title}`} title="Kéo thả hoặc dùng phím mũi tên"
              onDragStart={(event) => { draggedOrder.current = index; event.dataTransfer.setData("text/plain", widget); }} onDragEnd={() => { draggedOrder.current = null; }}
              onKeyDown={(event) => {
                const direction = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
                if (!direction) return;
                event.preventDefault();
                reorder(index, index + direction);
              }}>⠿</button>{widgets[widget].title}
          </li>)}</ol>
        </section>}
      </div>
    </div>
    {error && <p className={styles.activityEmpty} role="alert">{error}</p>}
    {moving && <p className={styles.movingHint} role="status">Chọn vị trí mới cho “{widgets[tab.zones[moving.zone][moving.index]]?.title}”
      <button type="button" onClick={() => setMoving(null)}>HỦY BỎ</button></p>}
    <div className={`${styles.board} ${styles.editBoard}`}>
      {cells(layout.top)}
      <div className={styles.boardColumns} style={{ gridTemplateColumns: layout.columns.map(({ width }) => `minmax(0, ${width}fr)`).join(" ") }}>
        {layout.columns.map(({ small, main }) => <div className={styles.boardColumn} key={main}>{cells(small)}{zoneBox(main)}</div>)}
      </div>
    </div>
  </div>;
}
