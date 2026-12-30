import type { EmployeeCustomValues } from "@/lib/employee-fields";
import css from "./personal-profile.module.css";

const info = [
  "Số thẻ BHYT",
  "Mã tỉnh cấp",
  "Trạng thái sổ",
  "Ngày nhận thẻ BHYT",
  "Ngày trả thẻ BHYT",
  "Ngày nhận sổ BH từ NLĐ",
  "Ngày nhận sổ BH đã chốt",
  "Ngày trả sổ cho NLĐ",
];
const types = ["BHXH", "Bảo hiểm TNLĐ-BNN", "BHYT", "Bảo hiểm thất nghiệp"];
const payers = ["Công ty đóng", "Người LĐ đóng"];

// Only explicitly saved values. Never use template defaults as an employee's insurance data.
function read(values: EmployeeCustomValues | undefined, name: string) {
  const fields = values?.fields.filter((f) => f.active && f.name.trim() === name);
  if (!fields || fields.length !== 1) return "";
  const field = fields[0];
  const val = values?.values.find((r) => r.fieldId === field.id && r.version > 0)?.value;
  if (typeof val !== "string" && typeof val !== "number") return "";
  const text = String(val).trim();
  return field.options?.find((o) => o.value === text)?.label ?? text;
}

export function PersonalInsuranceFields({ values }: { values?: EmployeeCustomValues }) {
  return (
    <>
      {info.map((label) => {
        const raw = read(values, label);
        const shown =
          label.startsWith("Ngày") && /^\d{4}-\d\d-\d\d$/.test(raw) ? raw.split("-").reverse().join("/") : raw;
        return (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{shown || "--"}</dd>
          </div>
        );
      })}
    </>
  );
}

export function PersonalContributions({ values }: { values?: EmployeeCustomValues }) {
  const rates = payers.map((p) =>
    types.map((t) => {
      const text = read(values, p + " " + t)
        .replace(",", ".")
        .replace(/\s*%$/, "");
      return /^\d+(\.\d+)?$/.test(text) && Number(text) <= 100 ? Number(text) : null;
    }),
  );
  // Do not present an incomplete sum as a total. An explicit zero counts as data.
  function total(items: (number | null)[]) {
    return items.every((v): v is number => v !== null) ? items.reduce((sum, v) => sum + v, 0) : null;
  }
  const rows = [...rates, types.map((_, i) => total(rates.map((r) => r[i])))];
  return (
    <div className={css.scroll}>
      <table className={css.table}>
        <thead>
          <tr>
            <th aria-label="Bên đóng" />
            {[...types, "Tổng cộng"].map((t) => (
              <th key={t}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              <th scope="row">{payers[index] ?? "Tổng cộng"}</th>
              {[...row, total(row)].map((v, i) => (
                <td key={i}>
                  {v === null ? "--" : v.toLocaleString("vi-VN", { maximumFractionDigits: 4 }) + "%"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
