import type { CatalogKind, DepartmentCatalogItem, DepartmentRecord } from "./org-chart-api";

// HR-09: labels and rows of the Phòng ban page, following 1Office Trial's admin-department.
export const PERMISSION_STRUCTURES: Record<string, string> = { company: "Công ty", branch: "Chi nhánh công ty", department: "Phòng ban" };

// Choices of a department form: the active rows, oldest first, plus the one the department already has.
export function catalogOptions(catalogs: Pick<DepartmentCatalogItem, "id" | "kind" | "name" | "active">[], kind: CatalogKind, selected?: string | null) {
  return catalogs.filter((item) => item.kind === kind && (item.active || item.id === selected)).map(({ id, name }) => ({ value: id, label: name })).reverse();
}

export type DirectoryRow = DepartmentRecord & { depth: number; displayTitle: string; isRoot: boolean; hasChildren: boolean };

// A, B, … Z, AA: 1Office numbers top-level departments with letters and the ones below with digits.
export function rootLetter(index: number): string {
  return (index >= 26 ? rootLetter(Math.floor(index / 26) - 1) : "") + String.fromCharCode(65 + index % 26);
}

// A code this app numbered by itself (DEP-001) stands for 1Office's empty code, so lists leave it out.
export const typedCode = (code?: string) => code && !/^DEP-\d+$/i.test(code) ? code : "";
export const codedName = ({ code, name }: { code?: string; name: string }) => typedCode(code) ? `[${code}] ${name}` : name;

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
      displayTitle: hasPrefix(department.name) ? codedName(department) : `${prefix}. ${codedName(department)}`
    });
    below.forEach((child, index) => append(child, depth + 1, depth === 0 ? String(index + 1) : `${prefix}.${index + 1}`));
  };
  (children.get(null) ?? []).forEach((department, index) => append(department, 0, rootLetter(index)));
  return rows;
}

// Nhân bản fills a new form with every field, as on 1Office. A numbered code is left empty so the copy
// gets the next one; a code someone typed is copied and must be changed.
export function copyOfDepartment(department: DepartmentRecord): DepartmentRecord {
  return {
    ...department, code: typedCode(department.code),
    ...(!department.supervisorsConfigured && department.headId ? { supervisorIds: [department.headId], supervisorsConfigured: true } : {})
  };
}

// "Thêm mới phòng ban con" on the chart: an empty form that already names its parent.
export function childOfDepartment(parent: DepartmentRecord): DepartmentRecord {
  return {
    id: "", code: "", name: "", parentId: parent.id, parentName: parent.name, headId: null, supervisorIds: [], supervisorsConfigured: true, head: null,
    permissionStructure: "department", departmentType: null, businessUnit: null, departmentTypeName: null, businessUnitName: null,
    description: null, isManagementUnit: false, status: "active", headcount: 0, childCount: 0
  };
}

export type ChartNode = { department: DepartmentRecord; children: ChartNode[] };

// The active departments as a tree, in the order of the list.
export function chartTree(departments: DepartmentRecord[]): ChartNode[] {
  const nodes = new Map(departments.filter(({ status }) => status === "active").map((department) => [department.id, { department, children: [] as ChartNode[] }]));
  const roots: ChartNode[] = [];
  for (const node of nodes.values()) (nodes.get(node.department.parentId ?? "")?.children ?? roots).push(node);
  return roots;
}
