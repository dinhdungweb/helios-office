// HR-09: Import of the Phòng ban page, with the rules of 1Office Trial's admin-department/import.
export const DEPARTMENT_IMPORT_FIELDS = ["Mã", "Tiêu đề", "Đơn vị quản lý", "Phòng ban cha", "Khối nghiệp vụ", "Loại phòng ban", "Mô tả", "Cấu trúc quyền"] as const;
export const REQUIRED_IMPORT_FIELDS = [7] as const;
const [CODE, NAME, MANAGEMENT, PARENT, UNIT, TYPE, DESCRIPTION, STRUCTURE] = [0, 1, 2, 3, 4, 5, 6, 7];

export const PERMISSION_STRUCTURES: Record<string, string> = { company: "Công ty", branch: "Chi nhánh công ty", department: "Phòng ban" };
// The catalog rows HOFF started with. Contracts and timesheets recognise branches and divisions by these ids.
export const BUSINESS_UNITS: Record<string, string> = { business: "Khối kinh doanh", operations: "Khối vận hành", accounting: "Khối kế toán", people: "Khối nhân sự" };
export const DEPARTMENT_TYPES: Record<string, string> = { department: "Phòng ban", branch: "Chi nhánh", team: "Nhóm", division: "Khối" };
export type AutoCreateField = "businessUnit" | "departmentType";

export type CatalogItem = { id: string; kind: AutoCreateField; name: string; active: boolean };

export type KnownDepartment = { id: string; code: string; name: string; parentId: string | null; businessUnit: string | null; departmentType: string | null; status: string };
export type ImportedDepartment = {
  id: string; code: string; name: string; parentId: string | null; permissionStructure: string;
  businessUnit: string | null; departmentType: string | null; description: string | null; isManagementUnit: boolean;
};
// `skipped` holds the fields whose text matched nothing: they stay empty and the row is still created.
export type ImportRowResult = { cells: string[]; error?: string; skipped?: number[] };

const same = (text: string) => text.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi");

function catalogValue(text: string, labels: Record<string, string>) {
  const wanted = same(text);
  return Object.entries(labels).find(([key, label]) => same(label) === wanted || key === wanted)?.[0] ?? null;
}

// A deleted built-in choice that is added again takes back its id, so branches and divisions are recognised again.
export function catalogId(kind: AutoCreateField, name: string, taken: { has(id: string): boolean }, newId: () => string) {
  const id = Object.entries(kind === "businessUnit" ? BUSINESS_UNITS : DEPARTMENT_TYPES).find(([, label]) => same(label) === same(name))?.[0];
  return id && !taken.has(id) ? id : newId();
}

// "Công ty ABC||Chi nhánh Hà Nội||Phòng hành chính": the last name, under the names before it.
export function findParent(text: string, departments: KnownDepartment[]) {
  const path = text.split("||").map(same);
  if (path.some((name) => !name)) return null;
  const byId = new Map(departments.map((department) => [department.id, department]));
  const found = departments.filter((department) => {
    if (department.status !== "active") return false;
    if (path.length === 1 && same(department.code) === path[0]) return true;
    let current: KnownDepartment | undefined = department;
    for (let index = path.length - 1; index >= 0; index -= 1) {
      if (!current || same(current.name) !== path[index]) return false;
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return true;
  });
  // Two departments may share a name; guessing would put the new one in the wrong place.
  return found.length === 1 ? found[0] : null;
}

export function planDepartmentImport(
  rows: { cells: string[] }[],
  cell: (row: { cells: string[] }, field: number) => string,
  existing: KnownDepartment[],
  catalogs: CatalogItem[],
  autoCreate: AutoCreateField[],
  newId: () => string
) {
  const known = [...existing];
  const codes = new Set(existing.map(({ code }) => code));
  let lastNumber = Math.max(0, ...existing.map(({ code }) => Number(/^DEP-(\d+)$/i.exec(code)?.[1] ?? 0)));
  // A generated code must not take one that a later row asks for.
  const reserved = new Set(rows.map((row) => cell(row, CODE)));
  const nextCode = () => {
    let code: string;
    do code = `DEP-${String(++lastNumber).padStart(3, "0")}`; while (codes.has(code) || reserved.has(code));
    return code;
  };
  const created: ImportedDepartment[] = [];
  const items = [...catalogs];
  const createdCatalogs: CatalogItem[] = [];

  const results = rows.map((row): ImportRowResult => {
    const { cells } = row;
    const name = cell(row, NAME);
    const code = cell(row, CODE);
    if (!name) return { cells, error: "Tên phòng ban bắt buộc phải nhập" };
    if (name.length < 2 || name.length > 200) return { cells, error: "Tên phòng ban từ 2 đến 200 ký tự" };
    if (code.length > 100) return { cells, error: "Mã tối đa 100 ký tự" };
    if (code && codes.has(code)) return { cells, error: "Mã đã tồn tại" };

    const skipped: number[] = [];
    const read = <T>(field: number, parse: (text: string) => T | null): T | null => {
      const text = cell(row, field);
      if (!text) return null;
      const value = parse(text);
      if (value === null) skipped.push(field);
      return value;
    };
    const catalog = (field: number, kind: AutoCreateField) => read(field, (text) => {
      const found = items.find((item) => item.active && item.kind === kind && same(item.name) === same(text));
      return found?.id ?? (autoCreate.includes(kind) && text.length <= 200 ? { create: text, kind } : null);
    });

    const structure = read(STRUCTURE, (text) => catalogValue(text, PERMISSION_STRUCTURES));
    const parent = read(PARENT, (text) => findParent(text, known));
    const management = read(MANAGEMENT, (text) => {
      const value = same(text);
      if (["có", "1", "x", "đơn vị quản lý"].includes(value)) return true;
      return ["không", "0"].includes(value) ? false : null;
    });
    const businessUnit = catalog(UNIT, "businessUnit");
    const departmentType = catalog(TYPE, "departmentType");
    if (parent && known.some((department) => department.parentId === parent.id && department.name === name)) {
      return { cells, error: "Tên phòng ban đã tồn tại trong phòng ban cha" };
    }

    // Only a row that is really created adds its unit and type.
    const catalogItem = (value: typeof businessUnit) => {
      if (value === null || typeof value === "string") return value;
      const item: CatalogItem = { id: catalogId(value.kind, value.create, new Set(items.map(({ id }) => id)), newId), kind: value.kind, name: value.create, active: true };
      items.push(item);
      createdCatalogs.push(item);
      return item.id;
    };
    const department: ImportedDepartment = {
      id: newId(), code: code || nextCode(), name, parentId: parent?.id ?? null, permissionStructure: structure ?? "department",
      businessUnit: catalogItem(businessUnit), departmentType: catalogItem(departmentType), description: cell(row, DESCRIPTION) || null, isManagementUnit: management ?? false
    };
    codes.add(department.code);
    known.push({ ...department, status: "active" });
    created.push(department);
    return skipped.length ? { cells, skipped: skipped.sort((left, right) => left - right) } : { cells };
  });
  return { created, createdCatalogs, results };
}
