import type { EmployeeFieldDefinition } from "../employee-fields/employee-field-values";
import { normalizeEmployeeFieldValue } from "../employee-fields/employee-field-values";
import { displayCustomValue, employeeFieldImportable, importCustomCell, referenceTypesOf, type ImportReferences } from "./employee-import-custom-cells";

const base = { required: false, multiple: false, sortOrder: 0, hint: "", placeholder: "", options: [], objectType: null, children: [] };
const field = (patch: Partial<EmployeeFieldDefinition>): EmployeeFieldDefinition => ({ ...base, name: "Trường", type: "char", ...patch } as EmployeeFieldDefinition);
const options = [{ value: "h44", label: "44 giờ", description: "" }, { value: "h48", label: "48 giờ", description: "" }];
const refs: ImportReferences = {
  user: [{ id: "acc-1", keys: ["Lê Văn A", "a@example.test", "NS001"] }, { id: "acc-2", keys: ["Trần B", "NS002"] }, { id: "acc-3", keys: ["Trần B", "NS003"] }],
  department: [{ id: "dep-1", keys: ["Phòng Kinh doanh", "KD"] }],
  employee: [{ id: "emp-1", keys: ["Lê Văn A", "NS001"] }]
};

describe("HR-35 import of custom field cells in Trial export format", () => {
  it("matches options and radios by label, case-insensitive, or by stored value", () => {
    expect(importCustomCell(field({ type: "options", options }), "44 GIỜ", refs)).toBe("h44");
    expect(importCustomCell(field({ type: "radio", options }), "h48", refs)).toBe("h48");
    expect(() => importCustomCell(field({ type: "options", options }), "40 giờ", refs)).toThrow('không có lựa chọn "40 giờ"');
  });

  it("splits multi-select and checkbox cells on commas or semicolons", () => {
    expect(importCustomCell(field({ type: "checkbox", options }), "44 giờ; 48 giờ, 44 giờ", refs)).toEqual(["h44", "h48"]);
    expect(importCustomCell(field({ type: "options", multiple: true, options }), "48 giờ", refs)).toEqual(["h48"]);
  });

  it("resolves users by display name, e-mail or employee code and rejects ambiguous names", () => {
    expect(importCustomCell(field({ type: "user" }), "  lê văn a ", refs)).toBe("acc-1");
    expect(importCustomCell(field({ type: "users" }), "a@example.test, NS003", refs)).toEqual(["acc-1", "acc-3"]);
    expect(() => importCustomCell(field({ type: "user" }), "Trần B", refs)).toThrow("hãy ghi mã");
    expect(() => importCustomCell(field({ type: "user" }), "Không có", refs)).toThrow("không tìm thấy");
  });

  it("resolves departments and linked employees, but not files", () => {
    expect(importCustomCell(field({ type: "department" }), "KD", refs)).toBe("dep-1");
    expect(importCustomCell(field({ type: "objects", objectType: "employee" }), "Lê Văn A", refs)).toBe("emp-1");
    const file = field({ type: "objects", objectType: "file" });
    expect(employeeFieldImportable(file)).toBe(false);
    expect(() => importCustomCell(file, "a.pdf", refs)).toThrow("không hỗ trợ import");
  });

  it("reads a table field as Trial's JSON rows keyed by child names", () => {
    const table = field({ name: "Theo dõi", type: "tableplus", children: [
      field({ id: "c1", name: "Thời gian kiểm tra", type: "date" }),
      field({ id: "c2", name: "Kết quả", type: "options", options }),
      field({ id: "c3", name: "Người kiểm tra", type: "user" })
    ] });
    const value = importCustomCell(table, JSON.stringify([{ "Thời gian kiểm tra": "2026-09-14", "Kết quả": "44 giờ", "Người kiểm tra": "NS001" }, { "thời gian kiểm tra": "15/09/2026", "Kết quả": "" }]), refs);
    expect(value).toEqual([{ c1: "2026-09-14", c2: "h44", c3: "acc-1" }, { c1: "2026-09-15" }]);
    expect(normalizeEmployeeFieldValue(table, value)).toEqual([{ c1: "2026-09-14", c2: "h44", c3: "acc-1" }, { c1: "2026-09-15", c2: null, c3: null }]);
    expect(referenceTypesOf([table])).toEqual(new Set(["user"]));
    expect(() => importCustomCell(table, "[{\"Cột lạ\":1}]", refs)).toThrow('không có cột "Cột lạ"');
    expect(() => importCustomCell(table, "không phải JSON", refs)).toThrow("JSON");
  });

  it("keeps scalar conversion: blank clears, dates in dd/mm/yyyy, numbers as typed", () => {
    expect(importCustomCell(field({ type: "char" }), "  ", refs)).toBeNull();
    expect(importCustomCell(field({ type: "date" }), "14/09/2026", refs)).toBe("2026-09-14");
    expect(importCustomCell(field({ type: "money" }), 1500000, refs)).toBe(1500000);
    expect(importCustomCell(field({ type: "monthyear" }), new Date(Date.UTC(2026, 8, 1)), refs)).toBe("2026-09");
  });
});

describe("HR-35 import preview shows Trial export text", () => {
  it("turns stored IDs and option values back into names and labels", () => {
    expect(displayCustomValue(field({ type: "users" }), ["acc-1", "acc-2"], refs)).toBe("Lê Văn A, Trần B");
    expect(displayCustomValue(field({ type: "options", options }), "h48", refs)).toBe("48 giờ");
    const table = field({ type: "tableplus", children: [field({ id: "c1", name: "Kết quả", type: "radio", options })] });
    expect(displayCustomValue(table, [{ c1: "h44" }, { c1: null }], refs)).toBe('[{"Kết quả":"44 giờ"},{}]');
  });
});
