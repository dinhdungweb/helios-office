import type { DepartmentRecord } from "./org-chart-api";

// HR-09: labels and rows of the Phòng ban page, following 1Office Trial's admin-department.
export const PERMISSION_STRUCTURES: Record<string, string> = { company: "Công ty", branch: "Chi nhánh công ty", department: "Phòng ban" };
export const BUSINESS_UNITS: Record<string, string> = { business: "Khối kinh doanh", operations: "Khối vận hành", accounting: "Khối kế toán", people: "Khối nhân sự" };
export const DEPARTMENT_TYPES: Record<string, string> = { department: "Phòng ban", branch: "Chi nhánh", team: "Nhóm", division: "Khối" };

type CatalogKey = "businessUnit" | "departmentType";
type CatalogSource = Pick<DepartmentRecord, "name" | CatalogKey>;

// The built-in choices plus the ones departments already use, which an import may have added.
export function catalogOptions(departments: Pick<DepartmentRecord, CatalogKey>[], key: CatalogKey) {
  const labels = key === "businessUnit" ? BUSINESS_UNITS : DEPARTMENT_TYPES;
  const used = departments.map((department) => department[key]).filter((value): value is string => Boolean(value));
  return [...new Set([...Object.keys(labels), ...used])].map((value) => ({ value, label: labels[value] ?? value }));
}

export function catalogRows(departments: CatalogSource[], key: CatalogKey) {
  return catalogOptions(departments, key).map(({ value, label }) => ({
    value, label, departments: departments.filter((department) => department[key] === value).map(({ name }) => name)
  }));
}

export type DirectoryRow = DepartmentRecord & { depth: number; displayTitle: string; isRoot: boolean; hasChildren: boolean };

// A, B, … Z, AA: 1Office numbers top-level departments with letters and the ones below with digits.
export function rootLetter(index: number): string {
  return (index >= 26 ? rootLetter(Math.floor(index / 26) - 1) : "") + String.fromCharCode(65 + index % 26);
}

const hasPrefix = (name: string) => /^([A-Z]|\d+(?:\.\d+)*)\.\s+/i.test(name.trim());

// Keeps the order given among siblings. A department whose parent is not in the list becomes a root.
export function directoryRows(departments: DepartmentRecord[]): DirectoryRow[] {
  const ids = new Set(departments.map(({ id }) => id));
  const children = new Map<string | null, DepartmentRecord[]>();
  for (const department of departments) {
    const key = department.parentId && ids.has(department.parentId) ? department.parentId : null;
    children.set(key, [...(children.get(key) ?? []), department]);
  }
  const rows: DirectoryRow[] = [];
  const append = (department: DepartmentRecord, depth: number, prefix: string) => {
    const below = children.get(department.id) ?? [];
    rows.push({
      ...department, depth, isRoot: depth === 0, hasChildren: below.length > 0,
      displayTitle: hasPrefix(department.name) ? department.name : `${prefix}. ${department.name}`
    });
    below.forEach((child, index) => append(child, depth + 1, depth === 0 ? String(index + 1) : `${prefix}.${index + 1}`));
  };
  (children.get(null) ?? []).forEach((department, index) => append(department, 0, rootLetter(index)));
  return rows;
}
