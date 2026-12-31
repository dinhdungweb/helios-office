"use client";

import { Fragment, useEffect, useState, type ComponentType } from "react";
import { PayrollRowMenu, type usePayrollRowMenu } from "@/components/payroll/payroll-row-menu";
import { RowActionConfiguration } from "@/components/ui/row-action-configuration";
import { MagicWand } from "@/lib/icons";
import { normalizeActionGroups } from "@/lib/payroll-detail-layout";

export type RowMenuConfig<Action extends string> = {
  /** Name in "Tùy chỉnh tác vụ chuột phải …". */
  title: string;
  /** Where the account's own sections are stored. */
  scope: string;
  defaults: Action[][];
  actions: Record<Action, { label: string; Icon: ComponentType<{ size?: number; "aria-hidden"?: "true" }> }>;
};
export type RowMenuCommand = { run: () => void; disabled?: boolean };

/**
 * A right-click menu in the sections the account chose with "Tùy chỉnh". An action without a command is
 * listed in the dialog but not in the menu, as 1Office does with "Xem nhanh" and "Chi tiết" of a department.
 */
export function ConfigurableRowMenu<Row, Action extends string>({ controller, label, config, commands }: {
  controller: ReturnType<typeof usePayrollRowMenu<Row>>;
  label: string;
  config: RowMenuConfig<Action>;
  commands: (row: Row) => Partial<Record<Action, RowMenuCommand>>;
}) {
  const { title, scope, defaults, actions } = config;
  const endpoint = `/api/user-preferences/${scope}`;
  // Kept with its endpoint, so a tab never shows the sections of the tab before it.
  const [stored, setStored] = useState<{ endpoint: string; value: unknown } | null>(null);
  const [configuring, setConfiguring] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void fetch(endpoint).then((response) => response.ok ? response.json() : null).catch(() => null)
      .then((result: { value?: unknown } | null) => { if (live) setStored({ endpoint, value: result?.value }); });
    return () => { live = false; };
  }, [endpoint]);

  const ready = stored?.endpoint === endpoint;
  const groups = normalizeActionGroups<Action>(ready ? stored.value : null, defaults);
  const { menu, close, anchor } = controller;
  const available: Partial<Record<Action, RowMenuCommand>> = menu ? commands(menu.row) : {};

  return <>
    <PayrollRowMenu controller={controller} label={label}>
      {groups.map((group) => group.filter((action) => available[action])).filter((group) => group.length).map((group) => (
        <Fragment key={group[0]}>
          {group.map((action) => {
            const { label: text, Icon } = actions[action];
            const { run, disabled } = available[action]!;
            return <button className="org-directory-edit" type="button" key={action} disabled={disabled}
              onClick={() => { close(); run(); }}><Icon size={16} aria-hidden="true" />{text}</button>;
          })}
          <hr />
        </Fragment>
      ))}
      <button className="org-directory-edit" type="button" disabled={!ready} onClick={() => { close(); setConfiguring(endpoint); }}>
        <MagicWand size={16} aria-hidden="true" />Tùy chỉnh
      </button>
    </PayrollRowMenu>
    {configuring === endpoint ? <RowActionConfiguration title={`Tùy chỉnh tác vụ chuột phải ${title}`} groups={groups} defaults={defaults}
      actions={actions} endpoint={endpoint} onDone={(value) => setStored({ endpoint, value })}
      onClose={() => { setConfiguring(null); anchor.current?.focus(); }} /> : null}
  </>;
}
