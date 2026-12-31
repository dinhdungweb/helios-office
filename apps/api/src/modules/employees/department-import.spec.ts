import { findParent, planDepartmentImport, type KnownDepartment } from "./department-import";

const department = (id: string, name: string, parentId: string | null = null, more: Partial<KnownDepartment> = {}): KnownDepartment =>
  ({ id, code: id.toUpperCase(), name, parentId, businessUnit: null, departmentType: null, status: "active", ...more });
// Cells in the order of DEPARTMENT_IMPORT_FIELDS.
const row = (values: Record<number, string>) => ({ cells: Array.from({ length: 8 }, (_, index) => values[index] ?? "") });
const plan = (rows: { cells: string[] }[], existing: KnownDepartment[] = [], autoCreate: ("businessUnit" | "departmentType")[] = []) => {
  let next = 0;
  return planDepartmentImport(rows, (line, field) => line.cells[field].trim(), existing, autoCreate, () => `new-${++next}`);
};

describe("department import, as on 1Office Trial", () => {
  it("creates the row and reports the values it could not recognise", () => {
    const { created, results } = plan([row({ 1: "QA_A" }), row({ 1: "QA_B", 7: "Sai" }), row({ 1: "QA_C", 3: "Không có", 4: "Khối lạ", 5: "Loại lạ", 7: "Phòng ban" })]);
    expect(created).toHaveLength(3);
    expect(created.every(({ permissionStructure, parentId }) => permissionStructure === "department" && parentId === null)).toBe(true);
    expect(results.map(({ skipped }) => skipped)).toEqual([undefined, [7], [3, 4, 5]]);
  });

  it("refuses a missing name and a code already in use, also inside the file", () => {
    const { created, results } = plan(
      [row({ 0: "X", 7: "Phòng ban" }), row({ 0: "OLD", 1: "Kho" }), row({ 0: "NEW", 1: "Kho" }), row({ 0: "NEW", 1: "Kho 2" })],
      [department("old", "Cũ")]
    );
    expect(results.map(({ error }) => error)).toEqual(["Tên phòng ban bắt buộc phải nhập", "Mã đã tồn tại", undefined, "Mã đã tồn tại"]);
    expect(created.map(({ code }) => code)).toEqual(["NEW"]);
  });

  it("puts a department under one created earlier in the same file", () => {
    const { created } = plan([row({ 1: "Chi nhánh Huế", 7: "Chi nhánh công ty" }), row({ 1: "Kho", 3: "Công ty||Chi nhánh Huế" }), row({ 1: "Kho", 3: "chi nhánh huế" })], [department("root", "Công ty")]);
    expect(created.map(({ parentId }) => parentId)).toEqual([null, null, "new-1"]);
    expect(created[0].permissionStructure).toBe("branch");
  });

  it("follows the || path and never guesses between two departments of one name", () => {
    const tree = [department("a", "Công ty"), department("b", "Huế", "a"), department("c", "Đà Nẵng", "a"), department("d", "Kho", "b"), department("e", "Kho", "c")];
    expect(findParent("Công ty||Huế||Kho", tree)?.id).toBe("d");
    expect(findParent("Đà Nẵng || kho", tree)?.id).toBe("e");
    expect(findParent("Kho", tree)).toBeNull();
    expect(findParent("E", tree)?.id).toBe("e");
    expect(findParent("Huế", [department("b", "Huế", null, { status: "archived" })])).toBeNull();
  });

  it("refuses a second department of the same name under one parent", () => {
    expect(plan([row({ 1: "Kho", 3: "Công ty" })], [department("a", "Công ty"), department("b", "Kho", "a")]).results[0].error).toBe("Tên phòng ban đã tồn tại trong phòng ban cha");
  });

  it("keeps a new unit or type only when asked to create it", () => {
    const line = [row({ 1: "Kho", 4: "Khối lạ", 5: "nhóm" }), row({ 1: "Xưởng", 4: "khối lạ" })];
    expect(plan(line).created.map(({ businessUnit, departmentType }) => [businessUnit, departmentType])).toEqual([[null, "team"], [null, null]]);
    expect(plan(line, [], ["businessUnit"]).created.map(({ businessUnit }) => businessUnit)).toEqual(["Khối lạ", "Khối lạ"]);
  });

  it("generates codes that skip the ones the file asks for", () => {
    const { created } = plan([row({ 1: "Một" }), row({ 0: "DEP-006", 1: "Hai" }), row({ 1: "Ba" })], [department("x", "Cũ", null, { code: "DEP-004" })]);
    expect(created.map(({ code }) => code)).toEqual(["DEP-005", "DEP-006", "DEP-007"]);
  });
});
