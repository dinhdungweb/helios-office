import { ResponsiveTable } from "@/components/ui/primitives";
import { payrollAggregates, payrollSources, payrollSystemLabel, type PayrollColumn } from "@/lib/payroll-template";
import { payrollColumnLetter, payrollIdentityColumns } from "@/lib/payroll-cycle";
import styles from "./payroll-detail.module.css";

export function PayrollFormulaColumns({ columns, includeEmployee = false }: { columns: PayrollColumn[]; includeEmployee?: boolean }) {
  const displayed = includeEmployee ? [
    ...payrollIdentityColumns.map((column): PayrollColumn => ({ ...column, source: "system", aggregate: "last", showOnPayslip: true, showInSummary: false })),
    ...columns.filter(({ source, value }) => source !== "system" || !["PERSONNEL_CODE", "PERSONNEL_NAME"].includes(value ?? ""))
  ] : columns;
  return (
    <details open className={styles.panel}>
      <summary><h2>Cấu hình các cột</h2></summary>
      <ResponsiveTable label="Cấu hình các cột">
        <table className={styles.grid}>
          <thead><tr><th>Cột</th><th>Tiêu đề cột</th><th>Từ khóa cột</th><th>Loại</th><th>Cách tính (công thức/hằng số)</th>
            <th>Giá trị của hàng tổng hợp khi tách dòng</th>{includeEmployee ? <><th>Lương tổng hợp</th><th>Phiếu lương</th></> : <><th>Phiếu lương</th><th>Lương tổng hợp</th></>}<th>Giá trị tổng hợp</th><th>Mô tả</th></tr></thead>
          <tbody>{displayed.map((column, index) => (
            <tr key={`${column.key}-${index}`}>
              <th scope="row">{payrollColumnLetter(index)}</th>
              <td>{column.label}</td>
              <td>{column.key}</td>
              <td>{column.source === "import" ? "Import" : payrollSources.find(({ value }) => value === column.source)?.label}</td>
              <td>{column.source === "system" ? payrollSystemLabel(column.value) : column.value}</td>
              <td>{column.aggregateFormula || (column.aggregate === "sum" ? "Tổng các giá trị hàng" : column.aggregate === "last"
                ? "Giá trị của hàng cuối cùng" : payrollAggregates.find(({ value }) => value === column.aggregate)?.label)}</td>
              {includeEmployee ? <><td>{column.showInSummary === false ? "Ẩn" : "Hiện"}</td><td>{column.showOnPayslip ? "Hiện" : "Ẩn"}</td></> : <><td>{column.showOnPayslip ? "Hiện" : "Ẩn"}</td><td>{column.showInSummary === false ? "Ẩn" : "Hiện"}</td></>}
              <td>{includeEmployee && index < payrollIdentityColumns.length ? "—" : payrollAggregates.find(({ value }) => value === (column.summaryAggregate ?? "sum"))?.label}</td><td>{column.description}</td>
            </tr>
          ))}</tbody>
        </table>
      </ResponsiveTable>
    </details>
  );
}
