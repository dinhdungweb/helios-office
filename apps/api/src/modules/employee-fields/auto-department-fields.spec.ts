import { departmentAtLevel, fillAutoDepartmentFields } from "./auto-department-fields";
import { normalizeEmployeeField } from "./employee-field-values";

const units = [{ id: "company", parentId: null }, { id: "branch", parentId: "company" }, { id: "team", parentId: "branch" }];
const byId = new Map(units.map((unit) => [unit.id, unit]));

describe("fields taken from the employee's department", () => {
  it("counts levels from the top and is empty below the employee's own department", () => {
    expect([1, 2, 3, 4].map((level) => departmentAtLevel(byId, "team", level))).toEqual(["company", "branch", "team", null]);
    expect(departmentAtLevel(byId, "gone", 1)).toBeNull();
    const loop = new Map([["a", { id: "a", parentId: "b" }], ["b", { id: "b", parentId: "a" }]]);
    expect(departmentAtLevel(loop, "a", 1)).toBe("b");
  });

  const field = (autoDepartmentLevel: number, more = {}) =>
    normalizeEmployeeField({ name: "Khối", type: "department", required: true, multiple: true, autoDepartmentLevel, ...more } as never);

  it("is never required nor multiple, and only a department field may use it", () => {
    expect(field(2)).toMatchObject({ autoDepartmentLevel: 2, required: false, multiple: false });
    expect(() => field(11)).toThrow();
    expect(() => field(1, { type: "text" })).toThrow();
  });

  it("adds, moves and removes stored values, and leaves right ones alone", async () => {
    const pii = { encrypt: (value: string) => value, decrypt: (value: string) => value };
    const stored = [{ employeeId: "moved", fieldId: "f", value: '"other"' }, { employeeId: "raised", fieldId: "f", value: '"branch"' }, { employeeId: "same", fieldId: "f", value: '"branch"' }];
    const values = { findMany: jest.fn().mockResolvedValue(stored), createMany: jest.fn(), update: jest.fn(), delete: jest.fn() };
    const employees = [["new", "team"], ["moved", "branch"], ["raised", "company"], ["same", "team"], ["top", "company"]].map(([id, departmentId]) => ({ id, departmentId }));
    const db = {
      employeeField: { findMany: jest.fn().mockResolvedValue([{ id: "f", definition: JSON.stringify(field(2)) }]) },
      employee: { findMany: jest.fn().mockResolvedValue(employees) }, department: { findMany: jest.fn().mockResolvedValue(units) }, employeeCustomFieldValue: values
    };
    expect(await fillAutoDepartmentFields(db as never, pii as never, employees.map(({ id }) => id))).toBe(3);
    expect(values.createMany).toHaveBeenCalledWith({ data: [{ employeeId: "new", fieldId: "f", value: '"branch"' }] });
    expect(values.update).toHaveBeenCalledTimes(1);
    expect(values.update.mock.calls[0][0]).toMatchObject({ where: { employeeId_fieldId: { employeeId: "moved", fieldId: "f" } }, data: { value: '"branch"' } });
    expect(values.delete).toHaveBeenCalledWith({ where: { employeeId_fieldId: { employeeId: "raised", fieldId: "f" } } });
  });
});
