import type { Route } from "next";
import type { ExportSource } from "@/components/user/contract-export-menu";

// HR-09: the fields and history pages of every export of the Phòng ban page.
const exportFields = [
  ["code", "Mã", "char"], ["name", "Tiêu đề", "char"], ["management", "Đơn vị quản lý", "enum"], ["createdAt", "Ngày tạo", "date"],
  ["parent", "Phòng ban cha", "department"], ["businessUnit", "Khối nghiệp vụ", "option"], ["departmentType", "Loại phòng ban", "option"],
  ["description", "Mô tả", "text"], ["structure", "Cấu trúc quyền", "enum"], ["level", "Cấp của phòng ban", "integer"], ["id", "ID", "char"], ["parentId", "ID phòng ban cha", "char"]
].map(([key, header, kind]) => ({ key, header, kind }));
const unitExportFields = [
  ["name", "Tên nghiệp vụ", "char"], ["departments", "Phòng ban", "text"], ["status", "Trạng thái", "enum"], ["createdAt", "Ngày tạo", "date"], ["createdBy", "Người tạo", "char"]
].map(([key, header, kind]) => ({ key, header, kind }));
const typeExportFields = [
  ["name", "Tiêu đề", "char"], ["status", "Trạng thái", "enum"], ["createdBy", "Người tạo", "char"], ["createdAt", "Ngày tạo", "date"], ["updatedBy", "Người sửa", "char"], ["updatedAt", "Ngày sửa", "date"]
].map(([key, header, kind]) => ({ key, header, kind }));
export const exportSource = (type: string, title: string, fields: typeof exportFields, exportsHref = "/admin/settings/org-chart/exports"): ExportSource => ({
  type, label: title.toLocaleLowerCase("vi"), historyLabel: `Lịch sử export ${title}`, historyHref: `${exportsHref}?type=${type}` as Route,
  progressHref: (job) => `${exportsHref}?type=${type}&ids=${encodeURIComponent(job)}` as Route,
  preference: `/api/user-preferences/${type}.export-fields`, allParams: {}, needsIds: false,
  loadFields: async () => ({ ok: true, data: fields }), fieldParam: (keys) => keys.join(",")
});
export const departmentExport = exportSource("departments", "Phòng ban, chi nhánh", exportFields);
export const departmentUnitExport = exportSource("department-units", "Khối nghiệp vụ", unitExportFields);
export const departmentTypeExport = exportSource("department-types", "Loại phòng ban", typeExportFields);
