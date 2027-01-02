import { exportSource } from "@/components/admin/department-exports";

export const userGroupExport = exportSource("user-groups", "Nhóm người dùng", [
  ["name", "Tên nhóm", "char"], ["systemAdmin", "Quản trị hệ thống", "enum"], ["isDefault", "Nhóm mặc định", "enum"], ["activeAccounts", "Tài khoản hoạt động", "integer"],
  ["lockedAccounts", "Tài khoản bị khóa", "integer"], ["licensePlan", "Loại tài khoản", "enum"], ["createdBy", "Người tạo", "char"], ["updatedBy", "Người sửa", "char"],
  ["createdAt", "Ngày tạo", "date"], ["updatedAt", "Ngày sửa", "date"]
].map(([key, header, kind]) => ({ key, header, kind })), "/admin/settings/accounts/groups/exports");
