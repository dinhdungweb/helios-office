"use client";

import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { RowActionConfiguration } from "@/components/ui/row-action-configuration";
import { ArrowSquareOut, CaretDown, CaretLeft, Clock, Columns, Copy, FileImport, MagicWand, PencilSimple, Plus, Reload, Trash, X } from "@/lib/icons";
import { detailLayout, mobileWidgets, normalizeActionGroups, normalizeDetailTabs, payrollDetailActionDefaults, payrollDetailTabDefaults,
  type PayrollDetailActionKey, type PayrollDetailTab, type PayrollRecordKind } from "@/lib/payroll-detail-layout";
import { payrollListKinds } from "@/lib/payroll-list-kinds";
import { PayrollDetailLayoutEditor } from "./payroll-detail-layout-editor";
import type { PayrollListUrl } from "./payroll-list-controls";
import { PayrollRowSubmenu } from "./payroll-row-menu";
import styles from "./payroll-detail.module.css";

type Definition = { label: string; bar?: string; Icon: ComponentType<{ size?: number }> };
const definitions: Record<PayrollDetailActionKey, Definition> = {
  create: { label: "Tạo bảng lương", bar: "Bảng lương", Icon: Plus }, import: { label: "Import", Icon: FileImport },
  status: { label: "Trạng thái", Icon: Reload }, edit: { label: "Sửa", Icon: PencilSimple }, delete: { label: "Xóa", Icon: Trash },
  copy: { label: "Nhân bản", Icon: Copy }, history: { label: "Lịch sử hoạt động", bar: "Lịch sử", Icon: Clock },
  layout: { label: "Sắp xếp bố cục", Icon: Columns }
};
// Like Trial, the bar holds the first five actions and the rest go under ⌄.
const barSize = 5;

export type PayrollDetailAction = { href: Route } | { onClick: () => void; disabled?: boolean } | { menu: ReactNode };
export type PayrollDetailPreferences = { actions: unknown; layout: unknown };
export type PayrollDetailWidgets = Record<string, { title: string; content: ReactNode }>;

export function PayrollDetailShell({ kind, mode, label, listUrl, url, recordUrl, actions, widgets, preferences, dataTabs = [], data }: {
  kind: PayrollRecordKind; mode: "full" | "slide" | "split"; label: string; listUrl: PayrollListUrl;
  /** The open record inside the list (keeps its filters) and on a page of its own. */
  url: Route; recordUrl: Route;
  actions: Partial<Record<Exclude<PayrollDetailActionKey, "layout">, PayrollDetailAction>>;
  widgets: PayrollDetailWidgets; preferences: PayrollDetailPreferences;
  dataTabs?: { key: string; label: string; title: string; href: Route }[]; data?: { key: string; content: ReactNode };
}) {
  const noun = payrollListKinds[kind].label;
  const search = useSearchParams();
  const bar = useRef<HTMLDivElement>(null);
  const [groups, setGroups] = useState(() => normalizeActionGroups<PayrollDetailActionKey>(preferences.actions, payrollDetailActionDefaults[kind]));
  const [tabs, setTabs] = useState(() => normalizeDetailTabs(preferences.layout, Object.keys(widgets), payrollDetailTabDefaults[kind]));
  const [configuring, setConfiguring] = useState(false);
  const [editing, setEditing] = useState(false);
  const requested = Number(search.get("tab") ?? 0);
  const current = tabs[requested] ? requested : 0;

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      for (const menu of bar.current?.querySelectorAll<HTMLDetailsElement>("details[open]") ?? []) {
        if (!menu.contains(event.target as Node)) menu.open = false;
      }
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  const available: Partial<Record<PayrollDetailActionKey, PayrollDetailAction>> = { ...actions, layout: { onClick: () => setEditing(true) } };
  const shown = groups.map((group) => group.filter((key) => available[key]));
  const inBar = shown.flat().slice(0, barSize);
  const more = shown.map((group) => group.filter((key) => !inBar.includes(key))).filter((group) => group.length);
  const close = (event: { currentTarget: HTMLElement }) => { const menu = event.currentTarget.closest("details"); if (menu) menu.open = false; };

  function render(key: PayrollDetailActionKey, short: boolean) {
    const action = available[key]!;
    const { label: full, bar: compact, Icon } = definitions[key];
    const text = <><Icon size={16} aria-hidden="true" /> {short ? compact ?? full : full}</>;
    if ("href" in action) return <Link key={key} href={action.href} onClick={close}>{text}</Link>;
    if ("onClick" in action) return <button key={key} type="button" disabled={action.disabled} onClick={(event) => { close(event); action.onClick(); }}>{text}</button>;
    if (!short) return <PayrollRowSubmenu key={key} icon={<Icon size={16} aria-hidden="true" />} label={full}>{action.menu}</PayrollRowSubmenu>;
    return <details key={key} className={styles.cycleActions}>
      <summary>{text}</summary>
      <div className={`${styles.actionMenu} ${styles.actionGroup}`} onClick={(event) => {
        if ((event.target as HTMLElement).closest("a, button")) close(event);
      }}>{action.menu}</div>
    </details>;
  }

  const Root = mode === "full" ? "main" : "section";
  const className = mode === "full" ? undefined : `${styles.cycleDetail}${mode === "slide" ? ` ${styles.overlay}` : ""}`;
  if (editing) return <Root aria-label={`Sắp xếp bố cục ${noun}`} className={className}>
    <PayrollDetailLayoutEditor kind={kind} tabs={tabs} current={current} widgets={widgets} onSaved={setTabs} onClose={() => setEditing(false)} />
  </Root>;

  return <Root aria-label={label} className={className}>
    <div className={styles.detailBar} ref={bar}>
      <nav className={styles.detailTabs} aria-label={label}>
        {mode === "full" && <Link className={styles.iconAction} href={listUrl} aria-label={`Danh sách ${noun.toLocaleLowerCase("vi")}`}><CaretLeft size={16} /></Link>}
        {tabs.map((tab, index) => {
          const active = !data && index === current;
          return <Link key={index} className={active ? styles.currentTab : undefined} href={(index ? `${url}&tab=${index}` : url) as Route} scroll={false}
            aria-current={active ? "page" : undefined}>{tab.name}</Link>;
        })}
        {dataTabs.map((tab) => <Link key={tab.key} className={tab.key === data?.key ? styles.currentTab : undefined} title={tab.title} href={tab.href} scroll={false}
          aria-current={tab.key === data?.key ? "page" : undefined}>{tab.label}</Link>)}
      </nav>
      <div className={styles.detailActions}>
        {inBar.map((key) => render(key, true))}
        {mode !== "full" && <Link href={recordUrl} title="Mở chi tiết toàn trang"><ArrowSquareOut size={16} aria-hidden="true" /> Chi tiết</Link>}
        <details className={styles.cycleActions}>
          <summary className={styles.actionToggle} aria-label="Thao tác khác"><CaretDown size={16} aria-hidden="true" /></summary>
          <div className={styles.actionMenu}>
            {more.map((group) => <div className={styles.actionGroup} key={group[0]}>{group.map((key) => render(key, false))}</div>)}
            <div className={styles.actionGroup}><button type="button" onClick={(event) => { close(event); setConfiguring(true); }}>
              <MagicWand size={16} aria-hidden="true" /> Tùy chỉnh</button></div>
          </div>
        </details>
        {mode !== "full" && <Link className={styles.iconAction} href={listUrl} scroll={false} aria-label="Đóng chi tiết"><X size={19} /></Link>}
      </div>
    </div>
    <div className={styles.recordBody}>{data ? data.content : <PayrollDetailBoard tab={tabs[current]} widgets={widgets} />}</div>
    {configuring && <RowActionConfiguration title={`Tùy chỉnh tác vụ chi tiết ${noun}`} groups={groups} defaults={payrollDetailActionDefaults[kind].map((group) => [...group]) as PayrollDetailActionKey[][]}
      actions={Object.fromEntries(payrollDetailActionDefaults[kind].flat().map((key) => [key, definitions[key]])) as Record<PayrollDetailActionKey, Definition>}
      endpoint={`/api/user-preferences/payroll.${kind}.detail-actions`} onDone={setGroups} onClose={() => setConfiguring(false)} />}
  </Root>;
}

function PayrollDetailBoard({ tab, widgets }: { tab: PayrollDetailTab; widgets: PayrollDetailWidgets }) {
  const { top, columns } = detailLayout(tab.layout);
  const mobile = mobileWidgets(tab);
  if (!mobile.length) return <p className={styles.activityEmpty}>Chưa có widget nào trong tab này</p>;
  const zone = (index: number, small = false) => (!small || tab.zones[index].length > 0) && <div key={index} className={styles.boardZone}>
    {tab.zones[index].map((widget, position) => <div key={position} style={{ order: mobile.indexOf(widget) }}>{widgets[widget].content}</div>)}
  </div>;
  const cells = (zones: number[]) => zones.some((index) => tab.zones[index].length) && <div className={styles.boardCells}>{zones.map((index) => zone(index, true))}</div>;
  return <div className={styles.board}>
    {cells(top)}
    <div className={styles.boardColumns} style={{ gridTemplateColumns: columns.map(({ width }) => `minmax(0, ${width}fr)`).join(" ") }}>
      {columns.map(({ small, main }) => <div className={styles.boardColumn} key={main}>{cells(small)}{zone(main)}</div>)}
    </div>
  </div>;
}
