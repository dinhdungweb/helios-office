import type { ReactNode } from "react";
import { EmptyState, ResponsiveTable } from "@/components/ui/primitives";
import { PencilSimple } from "@/lib/icons";
import { formatPayrollAmount, payrollColumnLetter, payrollIdentityColumns, type PayrollCycleItems, type PayrollCycleSummary } from "@/lib/payroll-cycle";
import { PayrollCycleCalculationAction } from "./payroll-cycle-calculation";
import { PayrollCycleInlineColumn } from "./payroll-cycle-inline-column";
import { PayrollCycleEmployeeActions } from "./payroll-cycle-employee-actions";
import { PayrollEmployeePayDetails } from "./payroll-employee-pay-details";
import { PayrollCycleCheckbox, PayrollCycleSelection, PayrollMemberSelectionBar } from "./payroll-cycle-selection";
import { PayrollCycleMutationAction } from "./payroll-cycle-mutation";
import styles from "./payroll-detail.module.css";

const amountColumns = [
  { label: "Tổng thu nhập", key: "TONG_THUNHAP" },
  { label: "Thực lĩnh", key: "THUC_LINH" },
  { label: "Tiền tệ", key: "CURRENCY" }
];

function NumberCell({ value, text, derived }: { value: string | null | undefined; text?: boolean; derived?: boolean }) {
  if (value == null) return <td className={styles.payrollValueCell} />;
  const display = displayCell(value, text);
  return <td className={styles.payrollValueCell}><span className={styles.payrollCell} data-derived={derived || undefined}
    data-text={text || undefined} title={display}>{display}</span></td>;
}

function displayCell(value: string, text?: boolean) {
  return text || !/^-?\d+(\.\d+)?$/.test(value) ? value : formatPayrollAmount(value);
}

function employeeProfileLink(employeeId: string, name: string) {
  return <a className={styles.employeeLink} href={`/user?customMenu=employee-profile&employeeId=${encodeURIComponent(employeeId)}`}>{name}</a>;
}

export function PayrollCycleGrid({ cycle, canManage, data }: { cycle: PayrollCycleSummary; canManage: boolean; data: PayrollCycleItems | null }) {
  if (!data) return <EmptyState title="Chưa có dữ liệu bảng lương" />;
  const { templateColumns, importedColumns } = data;
  const showAmounts = !templateColumns.length || data.items.some((item) => !item.calculation);
  const columns = [
    ...payrollIdentityColumns, ...templateColumns, ...(showAmounts ? amountColumns : []), ...importedColumns
  ];
  const editable = canManage && cycle.status === "draft";
  const count = data.items.length + data.pendingMembers.length;
  const selectable = new Set(canManage ? [
    ...data.items.filter(({ canEdit }) => canEdit).map(({ employeeId }) => employeeId),
    ...data.pendingMembers.filter(({ canEdit }) => canEdit).map(({ id }) => id)
  ] : []);

  function rowStart(index: number, employeeId: string, code: string, name: string, jobTitle?: string, action?: ReactNode, employeeCell?: ReactNode) {
    return <>
      <td className={styles.rowSelect}>
        <PayrollCycleCheckbox label={`Chọn ${name}`} ids={selectable.has(employeeId) ? [employeeId] : []} />
      </td>
      <td className={styles.rowControls}>{action}</td><td>{index + 1}</td>
      <td>{code}</td>{employeeCell ?? <th scope="row">{employeeProfileLink(employeeId, name)}</th>}<td>{jobTitle}</td>
    </>;
  }

  return <PayrollCycleSelection ids={[...selectable]}><section className={styles.sheetFrame} aria-label="Bảng lương theo nhân sự">
    <PayrollMemberSelectionBar cycleId={cycle.id} count={count} allowRemove={editable} />
    <ResponsiveTable label="Dòng lương của kỳ">
      <table className={`${styles.grid} ${styles.payrollSheet}`} style={{ minWidth: 656 + (columns.length - 4) * 146 }}>
        <colgroup>
          <col className={styles.selectColumn} /><col className={styles.controlColumn} /><col className={styles.indexColumn} /><col className={styles.codeColumn} />
          <col className={styles.employeeColumn} /><col className={styles.titleColumn} />
          {columns.slice(4).map(({ key }, index) => <col key={`${key}-${index}`} className={styles.amountColumn} />)}
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={3} className={styles.rowSelect} data-selection><PayrollCycleCheckbox label="Chọn tất cả nhân sự trong bảng lương" /></th>
            <th rowSpan={3} data-row-controls><span className="sr-only">Thao tác nhân sự</span></th>
            {columns.map((column, index) => <th key={index} data-identity={index < 3 ? index : undefined}>{column.label}</th>)}
          </tr>
          <tr>{columns.map((column, index) => <th key={index} data-identity={index < 3 ? index : undefined} className={styles.keyword}>{column.key}</th>)}</tr>
          <tr>{columns.map((column, index) => <th key={index} data-identity={index < 3 ? index : undefined} className={styles.columnLetter}>{payrollColumnLetter(index)}</th>)}</tr>
        </thead>
        <tbody>
          {data.items.map((row, index) => {
            const calculation = row.calculation;
            const outputs = data.calculationOutputs;
            const canEdit = editable && row.canEdit;
            const identity = [row.code, row.name, row.jobTitle ?? null];
            const amounts = [row.grossAmount, row.netAmount, row.currency];
            const extra = importedColumns.map(({ key }) => {
              const value = row.imported[key];
              return value == null ? null : typeof value === "boolean" ? (value ? "Có" : "Không") : String(value);
            });
            const details = [
              ...payrollIdentityColumns.slice(1).map((column, index) => ({ ...column, value: identity[index], showOnPayslip: Boolean(calculation) })),
              ...templateColumns.map((column) => {
                const value = calculation?.totals[column.key];
                return { key: column.key, label: column.label, value: value == null ? null : displayCell(value, column.inputType === "text"),
                  showOnPayslip: Boolean(calculation && column.showOnPayslip) };
              }),
              ...(showAmounts ? amountColumns.map((column, index) => ({
                ...column, value: amounts[index] == null ? null : displayCell(amounts[index])
              })) : []),
              ...importedColumns.map((column, index) => ({ ...column, value: extra[index] }))
            ];
            const employeeCell = canEdit && calculation?.revision && calculation.inputs?.length && outputs ? (
              <PayrollCycleEmployeeActions automatic={cycle.source === "attendance"} cycleId={cycle.id} employeeId={row.employeeId} name={row.name}
                columns={templateColumns} outputs={outputs} saved={calculation.inputs} revision={calculation.revision}>
                {employeeProfileLink(row.employeeId, row.name)}
              </PayrollCycleEmployeeActions>
            ) : null;
            const action = canEdit && !calculation && <PayrollCycleMutationAction className={styles.gridAction} change={{ operation: "edit", id: row.id, name: row.name, net: row.netAmount }}>
              <PencilSimple size={14} aria-hidden="true" /> Sửa
            </PayrollCycleMutationAction>;
            return <tr key={row.id}>
              {rowStart(index, row.employeeId, row.code, row.name, row.jobTitle, <>
                <PayrollEmployeePayDetails code={row.code} name={row.name} department={row.department} columns={details}
                  notes={row.fieldNotes} showPayslip={cycle.showPayslip} feedbackId={canManage && row.canEdit && cycle.status !== "draft" ? row.id : undefined} />
                {action}
              </>, employeeCell)}
              {templateColumns.map((column) => {
                if (canEdit && calculation?.revision && calculation.inputs?.length === 1 && outputs &&
                    (column.source === "formula" || (column.source === "import" && calculation.segments[0]?.[column.key] === calculation.totals[column.key]))) {
                  return <PayrollCycleInlineColumn key={column.key} column={column} cycleId={cycle.id}
                    employeeId={row.employeeId} name={row.name} outputs={outputs} revision={calculation.revision}
                    input={calculation.inputs[0]} total={calculation.totals[column.key]} />;
                }
                return <NumberCell key={column.key} value={calculation?.totals[column.key]} text={column.inputType === "text"}
                  derived={column.source === "system" || column.source === "constant"} />;
              })}
              {showAmounts && <>
                <NumberCell value={row.grossAmount} derived /><NumberCell value={row.netAmount} derived /><NumberCell value={row.currency} text />
              </>}
              {importedColumns.map(({ key }, index) => <NumberCell key={key} text value={extra[index]} />)}
            </tr>;
          })}
          {data.pendingMembers.map((member, index) => {
            const action = editable && member.canEdit && (templateColumns.length
              ? <PayrollCycleCalculationAction automatic={cycle.source === "attendance"} cycleId={cycle.id} employeeId={member.id} name={member.name} columns={templateColumns} outputs={data.calculationOutputs} />
              : <PayrollCycleMutationAction className={styles.gridAction} change={{ operation: "enter", id: cycle.id, employeeId: member.id, name: member.name }}>Nhập thực lĩnh</PayrollCycleMutationAction>);
            return <tr key={member.id}>
              {rowStart(data.items.length + index, member.id, member.code, member.name, member.jobTitle, action)}
              {columns.slice(4).map((_, index) => <td key={index} />)}
            </tr>;
          })}
        </tbody>
      </table>
    </ResponsiveTable>
    {!count && <EmptyState title="Chưa có nhân sự trong kỳ" />}
  </section></PayrollCycleSelection>;
}
