import { payrollCyclePath } from "@/lib/payroll-cycle";
import { payrollProductsPath } from "@/lib/payroll-settings";
import { payrollTemplatePath } from "@/lib/payroll-template";

export const payrollExportsPath = "/apps/payroll/export-histories";

// The three payroll lists share one export menu, history page and shortcut store.
export const payrollListKinds = {
  cycles: { path: payrollCyclePath, label: "Bảng lương", url: "/api/payroll/cycles/summary/export", idKey: "cycleIds", file: "danh-sach-bang-luong.xlsx",
    shortcuts: "payroll.list.shortcuts", fields: [
      { key: "createdBy", label: "Tạo bởi" }, { key: "progress", label: "% Tính toán" }, { key: "name", label: "Tên bảng lương" },
      { key: "status", label: "Trạng thái" }, { key: "departments", label: "Phòng ban áp dụng" }, { key: "positions", label: "Vị trí áp dụng" },
      { key: "employees", label: "Nhân sự" }, { key: "amount", label: "Tổng tiền" }, { key: "createdAt", label: "Ngày tạo" },
      { key: "keyword", label: "Từ khóa" }, { key: "period", label: "Thời gian áp dụng" }, { key: "template", label: "Loại bảng lương" }
    ] },
  templates: { path: payrollTemplatePath, label: "Loại bảng lương", url: "/api/payroll/templates/export", idKey: "templateIds", file: "danh-sach-loai-bang-luong.xlsx",
    shortcuts: "payroll.templates.shortcuts", fields: [
      { key: "createdBy", label: "Người tạo" }, { key: "code", label: "Mã loại bảng lương" }, { key: "name", label: "Tên bảng lương" },
      { key: "keyword", label: "Từ khoá đại diện" }, { key: "status", label: "Trạng thái" }, { key: "departments", label: "Phòng ban áp dụng" },
      { key: "positions", label: "Vị trí áp dụng" }, { key: "managers", label: "Người quản lý" }, { key: "followers", label: "Người theo dõi" },
      { key: "version", label: "Phiên bản" }, { key: "updatedAt", label: "Cập nhật" }
    ] },
  products: { path: payrollProductsPath, label: "Sản phẩm khoán", url: "/api/payroll/products/export", idKey: "productIds", file: "san-pham-khoan.xlsx",
    shortcuts: "payroll.products.shortcuts", fields: [
      { key: "code", label: "Mã sản phẩm" }, { key: "name", label: "Tên sản phẩm" }, { key: "unit", label: "Đơn vị" }, { key: "type", label: "Loại đơn giá" },
      { key: "weekday", label: "Giá ngày thường" }, { key: "weekend", label: "Giá ngày nghỉ tuần" }, { key: "holiday", label: "Giá ngày nghỉ lễ" },
      { key: "variant", label: "Chủng loại/ phiên bản sản phẩm" }, { key: "status", label: "Trạng thái" }, { key: "description", label: "Mô tả" }
    ] }
} as const;

export type PayrollExportKind = keyof typeof payrollListKinds;
export type PayrollExportHistory = { page: number; limit: number; total: number;
  items: { id: string; createdAt: string; rowCount: number | null; actor: string | null }[] };
