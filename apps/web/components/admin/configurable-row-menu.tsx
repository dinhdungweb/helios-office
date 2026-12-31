"use client";

import { Fragment, type ComponentType, type ReactNode } from "react";
import { PayrollRowMenu, PayrollRowSubmenu, type usePayrollRowMenu } from "@/components/payroll/payroll-row-menu";
import { RowActionConfiguration } from "@/components/ui/row-action-configuration";
import { useActionGroups } from "@/components/ui/use-action-groups";
import { MagicWand } from "@/lib/icons";

export type RowMenuConfig<Action extends string> = {
  /** Name in "Tùy chỉnh tác vụ chuột phải …". */
  title: string;
  /** Where the account's own sections are stored. */
  scope: string;
  defaults: Action[][];
  actions: Record<Action, { label: string; Icon: ComponentType<{ size?: number; "aria-hidden"?: "true" }> }>;
};
export type RowMenuCommand = { run: () => void; disabled?: boolean } | { submenu: (close: () => void) => ReactNode };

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
  const { groups, ready, setGroups, configuring, setConfiguring, endpoint } = useActionGroups(scope, defaults);
  const { menu, close, anchor } = controller;
  const available: Partial<Record<Action, RowMenuCommand>> = menu ? commands(menu.row) : {};

  return <>
    <PayrollRowMenu controller={controller} label={label}>
      {groups.map((group) => group.filter((action) => available[action])).filter((group) => group.length).map((group) => (
        <Fragment key={group[0]}>
          {group.map((action) => {
            const { label: text, Icon } = actions[action];
            const command = available[action]!;
            if ("submenu" in command) return <PayrollRowSubmenu key={action} className="org-directory-edit" icon={<Icon size={16} aria-hidden="true" />} label={text}>{command.submenu(close)}</PayrollRowSubmenu>;
            const { run, disabled } = command;
            return <button className="org-directory-edit" type="button" key={action} disabled={disabled}
              onClick={() => { close(); run(); }}><Icon size={16} aria-hidden="true" />{text}</button>;
          })}
          <hr />
        </Fragment>
      ))}
      <button className="org-directory-edit" type="button" disabled={!ready} onClick={() => { close(); setConfiguring(true); }}>
        <MagicWand size={16} aria-hidden="true" />Tùy chỉnh
      </button>
    </PayrollRowMenu>
    {configuring ? <RowActionConfiguration title={`Tùy chỉnh tác vụ chuột phải ${title}`} groups={groups} defaults={defaults}
      actions={actions} endpoint={endpoint} onDone={setGroups}
      onClose={() => { setConfiguring(false); anchor.current?.focus(); }} /> : null}
  </>;
}
