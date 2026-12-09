"use client";

import { useState, type ReactNode } from "react";
import { FormSelect } from "@/components/ui/form-controls";
import { ResponsiveTable } from "@/components/ui/primitives";
import type { PayrollCycleSummaryRow } from "@/lib/payroll-cycle";
import styles from "./payroll-detail.module.css";

const precisionOptions = Array.from({ length: 7 }, (_, index) => ({ value: String(index), label: String(index) }));

function displayAmount(value: string | null | undefined, precision: number) {
  if (value == null) return "—";
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = (negative ? value.slice(1) : value).split(".");
  const digits = whole + fraction.padEnd(precision, "0").slice(0, precision);
  const rounded = (BigInt(digits) + (Number(fraction[precision]) >= 5 ? 1n : 0n)).toString().padStart(precision + 1, "0");
  const integer = (precision ? rounded.slice(0, -precision) : rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const decimal = precision ? rounded.slice(-precision).replace(/0+$/, "") : "";
  const sign = negative && /[1-9]/.test(rounded) ? "-" : "";
  return sign + integer + (decimal ? `.${decimal}` : "");
}

export function PayrollCycleSummaryTable({ group, rows, columns, showAmounts, tabs, notice }: {
  group: string; rows: PayrollCycleSummaryRow[]; columns: { key: string; label: string }[];
  showAmounts: boolean; tabs: ReactNode; notice?: ReactNode;
}) {
  const [precision, setPrecision] = useState(3);
  const currencies = new Set(rows.map((row) => row.currency));
  return <section className={styles.panel}>
    <div className={styles.summaryToolbar}>
      <nav className={styles.summaryNav} aria-label="Nhóm tổng hợp lương">{tabs}</nav>
      <div className={styles.summaryPrecision}>
        <span>Làm tròn:</span>
        <FormSelect ariaLabel="Số chữ số làm tròn" menuLabel="Làm tròn" defaultValue="3" placeholder="3"
          options={precisionOptions} onValueChange={(value) => setPrecision(Number(value))} />
      </div>
    </div>
    {notice && <p className={styles.summaryNotice}>{notice}</p>}
    {rows.length ? <div className={styles.summaryTable}>
      <ResponsiveTable label={`Tổng hợp lương theo ${group.toLowerCase()}`}>
        <table className={`${styles.grid} ${styles.summaryGrid}`}>
          <thead><tr>
            <th>{group}</th><th className={styles.number}>Số nhân sự</th>
            {currencies.size > 1 && <th>Tiền tệ</th>}
            {columns.map(({ key, label }) => <th key={key} className={styles.number}>{label}</th>)}
            {showAmounts && <><th className={styles.number}>Tổng thu nhập</th><th className={styles.number}>Thực lĩnh</th></>}
          </tr></thead>
          <tbody>{rows.map((row) => (
            <tr key={row.id} data-parent={row.hasChildren || undefined} data-root={row.hasChildren && row.depth === 0 || undefined}>
              <th scope="row" style={{ paddingInlineStart: 16 + (row.depth ?? 0) * 24 }}>{row.label}</th>
              <td className={styles.number}>{row.count}</td>
              {currencies.size > 1 && <td>{row.currency}</td>}
              {columns.map(({ key }) => <td key={key} className={styles.number}>{displayAmount(row.values[key], precision)}</td>)}
              {showAmounts && <>
                <td className={styles.number}>{displayAmount(row.gross, precision)}</td>
                <td className={styles.number}>{displayAmount(row.net, precision)}</td>
              </>}
            </tr>
          ))}</tbody>
        </table>
      </ResponsiveTable>
    </div> : <p className={styles.payrollEmpty}>Chưa có dữ liệu tổng hợp</p>}
  </section>;
}
