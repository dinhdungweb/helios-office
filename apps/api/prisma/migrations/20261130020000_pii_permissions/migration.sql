-- Phase 4 (CORE-21, PY-07): permissions to see / change personal numbers and salary, limited by
-- data scope like the other per-employee permissions (src/common/data-scope/scopable-permissions.ts).
INSERT INTO "PermissionDefinition" ("key", "category", "label", "adminOnly", "scopable", "defaultScope", "sortOrder", "createdAt", "updatedAt") VALUES
  ('permission.employees-sensitive.view', 'Nhân sự', 'Xem giấy tờ, mã số thuế, BHXH, tài khoản ngân hàng, người thân', false, true, 'department', 44, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('permission.employees-sensitive.manage', 'Nhân sự', 'Sửa giấy tờ, mã số thuế, BHXH, tài khoản ngân hàng, người thân', false, true, 'department', 45, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('permission.salary.view', 'Nhân sự', 'Xem hồ sơ lương và mức lương trong hợp đồng', false, true, 'department', 46, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('permission.salary.manage', 'Nhân sự', 'Sửa hồ sơ lương', false, true, 'department', 47, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
