import assert from "node:assert/strict";
import test from "node:test";
import { groupChanges, permissionText } from "./permission-group-changes.ts";

const group = { name: "Kế toán", licensePlan: "standard", isDefault: false, systemAdmin: false, permissions: "" };

test("an edit lists every field and marks the changed ones", () => {
  const changed = groupChanges(group, { ...group, isDefault: true, permissions: "Nhân sự:\n- Hợp đồng" }).filter((field) => field.changed);
  assert.deepEqual(changed, [
    { label: "Nhóm mặc định", before: "Không", after: "Có", changed: true },
    { label: "Chi tiết quyền", before: "--", after: "Nhân sự:\n- Hợp đồng", changed: true }
  ]);
});
test("a save without a change marks nothing", () => {
  assert.equal(groupChanges(group, { ...group }).some((field) => field.changed), false);
});
test("permissions read like 1Office, without the empty sections", () => {
  assert.equal(permissionText([
    { category: "NHÂN SỰ", items: [{ label: "Hợp đồng", cells: ["Xem phòng ban", "Tạo mới"] }, { label: "Quyết định", cells: [] }] },
    { category: "CHẤM CÔNG", items: [] }
  ]), "Nhân sự:\n- Hợp đồng: Xem phòng ban, Tạo mới\n- Quyết định");
});
