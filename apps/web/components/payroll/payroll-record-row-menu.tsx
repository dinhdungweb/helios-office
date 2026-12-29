"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState, type ComponentType, type ReactNode } from "react";
import { RowActionConfiguration } from "@/components/ui/row-action-configuration";
import { ArrowSquareOut, Copy, MagicWand, PencilSimple, Plus, Reload, Trash } from "@/lib/icons";
import { normalizeActionGroups, payrollRowActionDefaults, type PayrollRecordKind, type PayrollRowAction } from "@/lib/payroll-detail-layout";
import { payrollListKinds } from "@/lib/payroll-list-kinds";
import styles from "./payroll-list.module.css";
import { PayrollDetailSubmenu, PayrollStatusSubmenu, usePayrollRecords } from "./payroll-records";
import { PayrollRowMenu, type usePayrollRowMenu } from "./payroll-row-menu";

const definitions: Record<PayrollRowAction, { label: string; Icon: ComponentType<{ size?: number }> }> = {
  create: { label: "Tạo bảng lương", Icon: Plus }, status: { label: "Trạng thái", Icon: Reload }, edit: { label: "Sửa", Icon: PencilSimple },
  delete: { label: "Xóa", Icon: Trash }, copy: { label: "Nhân bản", Icon: Copy }, detail: { label: "Chi tiết", Icon: ArrowSquareOut }
};

/** The right-click menu of a payroll list, in the sections the account chose with "Tùy chỉnh". */
export function PayrollRecordRowMenu<Row extends { id: string }>({ kind, controller, active, preference, onCreate }: {
  kind: PayrollRecordKind; controller: ReturnType<typeof usePayrollRowMenu<Row>>; active: (row: Row) => boolean; preference: unknown;
  onCreate?: (row: Row) => void;
}) {
  const records = usePayrollRecords();
  const defaults = payrollRowActionDefaults[kind];
  const { path, label: noun } = payrollListKinds[kind];
  const [groups, setGroups] = useState(() => normalizeActionGroups<PayrollRowAction>(preference, defaults));
  const [configuring, setConfiguring] = useState(false);
  const row = controller.menu?.row;
  const { close } = controller;

  function render(key: PayrollRowAction, current: Row): ReactNode {
    const { label, Icon } = definitions[key];
    const text = <><Icon size={16} aria-hidden="true" />{label}</>;
    if (key === "create") return onCreate && active(current) && <button key={key} type="button" onClick={() => { onCreate(current); close(); }}>{text}</button>;
    if (key === "status") return <PayrollStatusSubmenu key={key} current={active(current)} onSelect={(value) => { close(); records.setStatus([current.id], value); }} />;
    if (key === "delete") return <button key={key} type="button" onClick={() => { close(); records.askDelete([current.id]); }}>{text}</button>;
    if (key === "detail") return <PayrollDetailSubmenu key={key} href={`${path}?id=${current.id}` as Route} onDone={close} />;
    return <Link key={key} href={`${path}?id=${current.id}&mode=${key}` as Route} onClick={close}>{text}</Link>;
  }

  return <>
    {row && <PayrollRowMenu controller={controller} label={`Thao tác ${noun.toLocaleLowerCase("vi")}`}>
      {groups.map((group, index) => {
        const items = group.map((key) => render(key, row)).filter(Boolean);
        return items.length > 0 && <div className={styles.menuGroup} key={index}>{items}</div>;
      })}
      <div className={styles.menuGroup}><button type="button" onClick={() => { close(); setConfiguring(true); }}><MagicWand size={16} aria-hidden="true" />Tùy chỉnh</button></div>
    </PayrollRowMenu>}
    {configuring && <RowActionConfiguration title={`Tùy chỉnh tác vụ chuột phải ${noun}`} groups={groups} defaults={defaults.map((group) => [...group]) as PayrollRowAction[][]}
      actions={Object.fromEntries(defaults.flat().map((key) => [key, definitions[key]])) as typeof definitions}
      endpoint={`/api/user-preferences/payroll.${kind}.row-actions`} onDone={setGroups} onClose={() => setConfiguring(false)} />}
  </>;
}
