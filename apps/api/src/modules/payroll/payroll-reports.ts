import { PayrollDecimal } from "./payroll-expression";

type Decimal = InstanceType<typeof PayrollDecimal>;

// 1Office "Danh sách báo cáo" of payroll. "Thuế thu nhập cá nhân" is the tax page itself, so nobody can be made its viewer.
export const payrollReports = [
  { key: "received", group: "Lương tháng 13", title: "Theo lương thực nhận" },
  { key: "basic", group: "Lương tháng 13", title: "Theo lương cơ bản" },
  { key: "real", group: "Tổng thể", title: "Lương thực trả" },
  { key: "insurance", group: "Tổng thể", title: "Bảo hiểm" },
  { key: "month", group: "Tổng thể", title: "Dự tính lương tháng" },
  { key: "year", group: "Tổng thể", title: "Chi phí lương năm" },
  { key: "ratio", group: "Tổng thể", title: "Tỉ lệ lương hàng tháng" },
  { key: "tax", group: "Tổng thể", title: "Thuế thu nhập cá nhân" }
] as const;
export const payrollGridKeys = ["received", "basic", "real", "insurance", "month", "year", "ratio"] as const;
export type PayrollReportKey = typeof payrollGridKeys[number];
export const isPayrollReportKey = (key: string): key is PayrollReportKey => (payrollGridKeys as readonly string[]).includes(key);
export const isMonthReport = (key: PayrollReportKey) => key === "real" || key === "month";

export function payrollReportHeading(key: PayrollReportKey, year: string, month: number) {
  const period = `${String(month).padStart(2, "0")}/${year}`;
  return {
    received: "Lương tháng 13 theo lương thực nhận", basic: "Lương tháng 13 theo lương cơ bản",
    real: `Báo cáo thống kê lương thực trả tháng ${period}`, insurance: `Danh sách đóng bảo hiểm theo năm ${year}`,
    month: `Dự tính chi phí lương tháng ${period}`, year: `Chi phí lương theo năm ${year}`, ratio: `Tỉ lệ lương hàng tháng trong năm ${year}`
  }[key];
}

// The columns each figure is read from: 1Office's keyword, then the salary types this system already has.
const keywords = {
  basic: ["SALARY_TYPE_CB", "SALARY_9", "SALARY_8"], dayWage: ["SALARY_6", "SALARY_TYPE_NC", "SALARY_TYPE_CB"], salesWage: ["SALARY_4", "SALARY_TYPE_KD"],
  allowance: ["SALARY_ALLOW"], insurance: ["DEDUCT_INSURANCE"], taxable: ["TAXABLE_INCOME"], tax: ["PIT"]
} as const;
type Figure = keyof typeof keywords | "gross" | "net";
export type PayrollReportEntry = { employeeId: string; departmentId: string; month: number } & Record<Figure, Decimal>;

const zero = new PayrollDecimal(0);

// A column counts when its own keyword, or the system value it shows, is the one asked for.
export function payrollReportFigures(values: Record<string, string>, columns: { key: string; source?: string; value?: string }[], amounts: { gross: string | null; net: string }) {
  const read = (names: readonly string[]) => {
    for (const name of names) {
      for (const key of [name, ...columns.flatMap((column) => column.source === "system" && column.value === name ? [column.key] : [])]) {
        const value = values[key];
        if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)) return new PayrollDecimal(value);
      }
    }
    return zero;
  };
  const figures = Object.fromEntries(Object.entries(keywords).map(([key, names]) => [key, read(names)])) as Record<keyof typeof keywords, Decimal>;
  return { ...figures, net: new PayrollDecimal(amounts.net), gross: new PayrollDecimal(amounts.gross ?? amounts.net) };
}

export type PayrollReportColumn = { key: string; label: string; group?: string; text?: boolean; center?: boolean; hint?: string };
export type PayrollReportRow = { id: string; level?: number; cells: Record<string, string> };
type Grid = { columns: PayrollReportColumn[]; rows: PayrollReportRow[] };
type Person = { id: string; code: string; name: string };
type Department = { id: string; name: string; parentId: string | null };

const monthNumbers = Array.from({ length: 12 }, (_, index) => index + 1);
const sum = (entries: PayrollReportEntry[], figure: Figure) => entries.reduce((total, entry) => total.plus(entry[figure]), zero);
const text = (value: Decimal) => value.toDecimalPlaces(2).toFixed();
const divide = (value: Decimal, by: Decimal | number) => new PayrollDecimal(by).isZero() ? zero : value.div(by);
const percent = (value: Decimal, of: Decimal) => text(divide(value.times(100), of));
const headcount = (entries: PayrollReportEntry[]) => new Set(entries.map(({ employeeId }) => employeeId)).size;

function letters(index: number): string {
  return (index >= 26 ? letters(Math.floor(index / 26) - 1) : "") + String.fromCharCode(65 + index % 26);
}

// The department tree with 1Office's numbering: "A." at the top, then "1.", "1.1.". Each row covers its whole branch.
export function departmentRows(departments: Department[], roots: string[], level: number | null) {
  const known = new Map(departments.map((row) => [row.id, row]));
  const children = new Map<string, Department[]>();
  for (const row of departments) if (row.parentId) children.set(row.parentId, [...children.get(row.parentId) ?? [], row]);
  const underRoot = (row: Department) => {
    const visited = new Set([row.id]);
    let node = known.get(row.parentId ?? "");
    while (node && !visited.has(node.id)) {
      if (roots.includes(node.id)) return true;
      visited.add(node.id);
      node = known.get(node.parentId ?? "");
    }
    return false;
  };
  const tops = departments.filter((row) => roots.length ? roots.includes(row.id) && !underRoot(row) : !known.has(row.parentId ?? ""));
  const rows: { id: string; label: string; level: number; branch: Set<string> }[] = [];
  const visit = (row: Department, depth: number, number: string, path: Set<string>): Set<string> => {
    const branch = new Set([row.id]);
    if (level === null || depth <= level) rows.push({ id: row.id, label: `${number}. ${row.name}`, level: depth, branch });
    (children.get(row.id) ?? []).filter(({ id }) => !path.has(id)).forEach((child, index) => {
      for (const id of visit(child, depth + 1, depth ? `${number}.${index + 1}` : String(index + 1), new Set([...path, child.id]))) branch.add(id);
    });
    return branch;
  };
  tops.forEach((row, index) => visit(row, 0, letters(index), new Set([row.id])));
  return rows;
}

function personGrid(entries: PayrollReportEntry[], people: Person[], figure: "net" | "basic" | "insurance"): Grid {
  const insurance = figure === "insurance";
  const months = monthNumbers.map((month) => ({ key: `m${month}`, label: `Tháng ${month}` }));
  const total = { key: "total", label: insurance ? "Tổng" : "Tổng lương cơ bản" };
  const average = { key: "average", label: "Trung bình",
    ...(figure === "net" && { hint: "Lương bình quân của 1 tháng trong năm. Được tính bằng tổng lương thực nhận chia cho 12 tháng trong năm" }) };
  const byPerson = new Map<string, PayrollReportEntry[]>();
  for (const entry of entries) byPerson.set(entry.employeeId, [...byPerson.get(entry.employeeId) ?? [], entry]);
  return {
    columns: [{ key: "code", label: insurance ? "Mã nhân viên" : "Mã NV", text: true }, { key: "name", label: "Họ và tên", text: true },
      ...(insurance ? [total, ...months] : [...months, total, average])],
    rows: people.flatMap((person) => {
      const own = byPerson.get(person.id) ?? [];
      if (!own.length || insurance && own.every((entry) => entry.insurance.isZero())) return [];
      const all = sum(own, figure);
      return [{ id: person.id, cells: { code: person.code, name: person.name, total: text(all), ...(!insurance && { average: text(all.div(12)) }),
        ...Object.fromEntries(monthNumbers.map((month) => [`m${month}`, text(sum(own.filter((entry) => entry.month === month), figure))])) } }];
    })
  };
}

const ratioFigures = [["dayWage", "Lương ngày công"], ["allowance", "Phụ cấp"], ["salesWage", "Lương doanh số"], ["taxable", "Lương chịu thuế"],
  ["tax", "Thuế TNCN"], ["net", "Lương trả người lao động"]] as const;

// `entries` follow every filter except the departments of a department report, whose percentages compare with everyone.
export function payrollReportGrid(key: PayrollReportKey, input: {
  entries: PayrollReportEntry[]; people: Person[]; departments: Department[]; roots: string[]; level: number | null;
}): Grid {
  const { entries, people } = input;
  if (key === "received") return personGrid(entries, people, "net");
  if (key === "basic" || key === "insurance") return personGrid(entries, people, key);
  if (key === "ratio") return {
    columns: [{ key: "month", label: "Tổng", group: "Tháng", text: true }, ...ratioFigures.map(([figure, group]) => ({ key: figure, label: "Tổng (%)", group, center: true }))],
    rows: entries.length ? monthNumbers.map((month) => ({ id: String(month), cells: { month: `Tháng ${month}`,
      ...Object.fromEntries(ratioFigures.map(([figure]) => [figure, percent(sum(entries.filter((entry) => entry.month === month), figure), sum(entries, figure))])) } })) : []
  };

  const branches = departmentRows(input.departments, input.roots, input.level);
  const grid = (columns: PayrollReportColumn[], cells: (own: PayrollReportEntry[]) => Record<string, string>): Grid => ({
    columns: [{ key: "department", label: "Phòng ban", text: true }, ...columns],
    rows: branches.map(({ id, label, level, branch }) => ({ id, level, cells: { department: label, ...cells(entries.filter(({ departmentId }) => branch.has(departmentId))) } }))
  });

  if (key === "real") {
    const [average, before, after] = ["Bình quân lương", "Tổng lương trước thuế", "Tổng lương sau thuế"];
    return grid([
      { key: "people", label: "Số nhân sự", group: average, center: true }, { key: "average", label: "Bình quân lương", group: average },
      { key: "dayWage", label: "Lương ngày công (%)", group: before, center: true }, { key: "salesWage", label: "Lương doanh số (%)", group: before, center: true },
      { key: "gross", label: "Tổng lương", group: before },
      { key: "allowance", label: "Phụ cấp" }, { key: "insurance", label: "Bảo hiểm" }, { key: "tax", label: "Thuế thu nhập cá nhân" },
      { key: "net", label: "Tổng lương thực nhận", group: after }, { key: "share", label: "Tỷ lệ theo phòng ban", group: after, center: true }
    ], (own) => {
      // 1Office adds up the averages and percentages of the lower departments (900%). Here they come from the totals of the branch.
      const gross = sum(own, "gross"), net = sum(own, "net"), count = headcount(own);
      return { people: String(count), average: text(divide(gross, count)), dayWage: percent(sum(own, "dayWage"), gross), salesWage: percent(sum(own, "salesWage"), gross),
        gross: text(gross), allowance: text(sum(own, "allowance")), insurance: text(sum(own, "insurance")), tax: text(sum(own, "tax")), net: text(net), share: percent(net, gross) };
    });
  }

  if (key === "month") {
    const [wage, cost] = ["Lương ngày công tháng quy đổi", "Tổng chi phí"];
    const costOf = (own: PayrollReportEntry[]) => sum(own, "dayWage").plus(sum(own, "allowance")).plus(sum(own, "insurance"));
    return grid([
      { key: "wage", label: "Lương", group: wage }, { key: "wageShare", label: "Tỷ trọng", group: wage, center: true },
      { key: "allowance", label: "Phụ cấp theo tháng quy đổi" }, { key: "insurance", label: "Chi phí đóng bảo hiểm tạm tính" },
      { key: "cost", label: "Chi phí", group: cost }, { key: "costShare", label: "Tỷ trọng", group: cost, center: true }
    ], (own) => ({ wage: text(sum(own, "dayWage")), wageShare: percent(sum(own, "dayWage"), sum(entries, "dayWage")), allowance: text(sum(own, "allowance")),
      insurance: text(sum(own, "insurance")), cost: text(costOf(own)), costShare: percent(costOf(own), costOf(entries)) }));
  }

  // Like 1Office, the yearly average divides by the months that have a payroll for anyone.
  const paidMonths = new Set(entries.map(({ month }) => month)).size;
  return grid([
    { key: "total", label: "Tổng lũy kế", group: "Tổng lũy kế" }, { key: "average", label: "Bình quân", group: "Tổng lũy kế" },
    ...monthNumbers.flatMap((month) => [{ key: `g${month}`, label: "Tổng lương", group: `Tháng ${month}` },
      { key: `p${month}`, label: "Số nhân sự", group: `Tháng ${month}`, center: true }, { key: `a${month}`, label: "Bình quân", group: `Tháng ${month}` }])
  ], (own) => ({ total: text(sum(own, "gross")), average: text(divide(sum(own, "gross"), paidMonths)),
    ...Object.fromEntries(monthNumbers.flatMap((month) => {
      const rows = own.filter((entry) => entry.month === month), gross = sum(rows, "gross"), count = headcount(rows);
      return [[`g${month}`, text(gross)], [`p${month}`, String(count)], [`a${month}`, text(divide(gross, count))]];
    })) }));
}
