export const employees = [
  {
    id: "emp-001",
    code: "HL-001",
    name: "Đặng Đình Dũng",
    department: "Phòng Phát triển sản phẩm",
    title: "Web Lead",
    managerId: "emp-010",
    status: "active",
    startDate: "2024-03-15"
  },
  {
    id: "emp-002",
    code: "HL-002",
    name: "Nguyễn Hải Anh",
    department: "Phòng HCNS",
    title: "HR Executive",
    managerId: "emp-011",
    status: "active",
    startDate: "2023-09-01"
  },
  {
    id: "emp-003",
    code: "HL-003",
    name: "Lê Minh Khang",
    department: "Phòng Bán hàng online",
    title: "Sales Specialist",
    managerId: "emp-012",
    status: "active",
    startDate: "2025-01-06"
  }
];

export const accountPermissionCatalog = [
  {
    key: "module.hrm.employees",
    category: "Module",
    label: "Hồ sơ nhân sự",
    adminOnly: false
  },
  {
    key: "module.hrm.contracts",
    category: "Module",
    label: "Hợp đồng",
    adminOnly: false
  },
  {
    key: "module.hrm.decisions",
    category: "Module",
    label: "Quyết định",
    adminOnly: false
  },
  {
    key: "module.recruitment.proposals",
    category: "Module",
    label: "Đề xuất tuyển",
    adminOnly: false
  },
  {
    key: "module.recruitment.pipeline",
    category: "Module",
    label: "Tuyển dụng",
    adminOnly: false
  },
  {
    key: "module.recruitment.care",
    category: "Module",
    label: "Chăm sóc",
    adminOnly: false
  },
  {
    key: "module.attendance",
    category: "Module",
    label: "Chấm công",
    adminOnly: false
  },
  {
    key: "module.attendance.timesheets",
    category: "Module",
    label: "Bảng chấm công",
    adminOnly: false
  },
  {
    key: "module.payroll.tables",
    category: "Module",
    label: "Bảng lương",
    adminOnly: false
  },
  {
    key: "module.payroll.types",
    category: "Module",
    label: "Loại bảng lương",
    adminOnly: false
  },
  {
    key: "module.requests",
    category: "Module",
    label: "Đơn từ",
    adminOnly: false
  },
  {
    key: "module.assets",
    category: "Module",
    label: "Tài sản",
    adminOnly: false
  },
  {
    key: "module.insurance",
    category: "Module",
    label: "IVAN",
    adminOnly: false
  },
  {
    key: "module.calendar.events",
    category: "Module",
    label: "Sự kiện",
    adminOnly: false
  },
  {
    key: "module.documents.company",
    category: "Module",
    label: "Tài liệu công ty",
    adminOnly: false
  },
  {
    key: "module.documents.personal",
    category: "Module",
    label: "Tài liệu cá nhân",
    adminOnly: false
  },
  {
    key: "module.kpi.evaluation",
    category: "Module",
    label: "Đánh giá KPI",
    adminOnly: false
  },
  {
    key: "module.kpi.goals",
    category: "Module",
    label: "Quản lý mục tiêu",
    adminOnly: false
  },
  {
    key: "module.work.tasks",
    category: "Module",
    label: "Công việc",
    adminOnly: false
  },
  {
    key: "module.work.timesheet",
    category: "Module",
    label: "Timesheet",
    adminOnly: false
  },
  {
    key: "module.work.projects",
    category: "Module",
    label: "Dự án",
    adminOnly: false
  },
  {
    key: "module.performance.reviews",
    category: "Module",
    label: "Đánh giá",
    adminOnly: false
  },
  {
    key: "module.digital_signature.signatures",
    category: "Module",
    label: "Chữ ký số",
    adminOnly: false
  },
  {
    key: "module.digital_signature.records",
    category: "Module",
    label: "Hồ sơ ký số",
    adminOnly: false
  },
  {
    key: "module.reports",
    category: "Module",
    label: "Báo cáo",
    adminOnly: false
  },
  {
    key: "module.reports.dashboard",
    category: "Module",
    label: "Dashboard",
    adminOnly: false
  },
  {
    key: "module.social.groups",
    category: "Module",
    label: "Nhóm",
    adminOnly: false
  },
  {
    key: "module.social.posts",
    category: "Module",
    label: "Bài viết",
    adminOnly: false
  },
  {
    key: "module.social.wall",
    category: "Module",
    label: "Tường công ty",
    adminOnly: false
  },
  {
    key: "module.support.tickets",
    category: "Module",
    label: "Ticket",
    adminOnly: false
  },
  {
    key: "module.training",
    category: "Module",
    label: "Đào tạo",
    adminOnly: false
  },
  {
    key: "module.automation.rules",
    category: "Module",
    label: "Tự động",
    adminOnly: false
  },
  {
    key: "module.automation.alerts",
    category: "Module",
    label: "Cảnh báo",
    adminOnly: false
  },
  {
    key: "module.automation.approvals",
    category: "Module",
    label: "Quy trình duyệt",
    adminOnly: false
  },
  {
    key: "module.assistant.knowledge",
    category: "Module",
    label: "Tri thức",
    adminOnly: false
  },
  {
    key: "system.organization.manage",
    category: "Quản trị hệ thống",
    label: "Cài đặt sơ đồ tổ chức",
    adminOnly: true
  },
  {
    key: "system.accounts.manage",
    category: "Quản trị hệ thống",
    label: "Kích hoạt, đóng tài khoản nhân viên",
    adminOnly: true
  },
  {
    key: "system.approval_flow.manage",
    category: "Quản trị hệ thống",
    label: "Thiết lập quy trình duyệt",
    adminOnly: true
  },
  {
    key: "system.open_api.manage",
    category: "Quản trị hệ thống",
    label: "Cấu hình Open API",
    adminOnly: true
  },
  {
    key: "system.branding.manage",
    category: "Quản trị hệ thống",
    label: "Thay đổi giao diện và logo công ty",
    adminOnly: true
  },
  {
    key: "reports.company.view",
    category: "Báo cáo",
    label: "Xem báo cáo tổng thể",
    adminOnly: false
  },
  {
    key: "approvals.critical.approve",
    category: "Phê duyệt",
    label: "Phê duyệt đơn từ quan trọng",
    adminOnly: false
  },
  {
    key: "employees.department.manage",
    category: "Nhân sự",
    label: "Quản lý nhân sự trong bộ phận",
    adminOnly: false
  },
  // Phase 4 (CORE-21, PY-07): personal numbers and salary, decrypted only with these, in scope.
  {
    key: "permission.employees-sensitive.view",
    category: "Nhân sự",
    label: "Xem giấy tờ, mã số thuế, BHXH, tài khoản ngân hàng, người thân",
    adminOnly: false
  },
  {
    key: "permission.employees-sensitive.manage",
    category: "Nhân sự",
    label: "Sửa giấy tờ, mã số thuế, BHXH, tài khoản ngân hàng, người thân",
    adminOnly: false
  },
  {
    key: "permission.salary.view",
    category: "Nhân sự",
    label: "Xem hồ sơ lương và mức lương trong hợp đồng",
    adminOnly: false
  },
  {
    key: "permission.salary.manage",
    category: "Nhân sự",
    label: "Sửa hồ sơ lương",
    adminOnly: false
  },
  {
    key: "hr.dashboard.attendance.view",
    category: "Dashboard HCNS",
    label: "Xem widget chấm công HCNS",
    adminOnly: false
  },
  {
    key: "hr.dashboard.requests.view",
    category: "Dashboard HCNS",
    label: "Xem widget đơn từ HCNS",
    adminOnly: false
  },
  {
    key: "hr.dashboard.people.view",
    category: "Dashboard HCNS",
    label: "Xem widget biến động nhân sự",
    adminOnly: false
  },
  {
    key: "hr.dashboard.contracts.view",
    category: "Dashboard HCNS",
    label: "Xem widget hợp đồng HCNS",
    adminOnly: false
  },
  {
    key: "hr.dashboard.organization.view",
    category: "Dashboard HCNS",
    label: "Xem widget cơ cấu tổ chức HCNS",
    adminOnly: false
  },
  {
    key: "hr.dashboard.analytics.view",
    category: "Dashboard HCNS",
    label: "Xem widget BI HRM",
    adminOnly: false
  },
  {
    key: "hr.dashboard.modules.view",
    category: "Dashboard HCNS",
    label: "Xem widget nghiệp vụ HRM",
    adminOnly: false
  },
  {
    key: "hr.dashboard.birthdays.view",
    category: "Dashboard HCNS",
    label: "Xem widget sinh nhật nội bộ",
    adminOnly: false
  },
  {
    key: "hr.dashboard.shortcuts.view",
    category: "Dashboard HCNS",
    label: "Xem lối tắt HCNS",
    adminOnly: false
  },
  {
    key: "attendance.device.manage",
    category: "Chấm công",
    label: "Quản lý xác thực thiết bị chấm công",
    adminOnly: false
  },
  {
    key: "permission.attendance-period.lock",
    category: "Chấm công",
    label: "Chốt / mở chốt kỳ công",
    adminOnly: false
  },
  {
    key: "permission.leave.manage",
    category: "Đơn từ",
    label: "Quản lý loại nghỉ và quỹ phép",
    adminOnly: false
  },
  {
    key: "requests.personal.create",
    category: "Cá nhân",
    label: "Tạo đơn từ cá nhân",
    adminOnly: false
  },
  {
    key: "tasks.assigned.update",
    category: "Cá nhân",
    label: "Cập nhật công việc được giao",
    adminOnly: false
  },
  {
    key: "reports.personal.view",
    category: "Cá nhân",
    label: "Xem báo cáo cá nhân",
    adminOnly: false
  },
  {
    key: "menu.user.loans",
    category: "Menu Trang cá nhân",
    label: "Thêm module Vay vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.user.attendance",
    category: "Menu Trang cá nhân",
    label: "Thêm module Công vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.user.payroll",
    category: "Menu Trang cá nhân",
    label: "Thêm module Lương vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.user.requests",
    category: "Menu Trang cá nhân",
    label: "Thêm module Đơn từ vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.user.profile",
    category: "Menu Trang cá nhân",
    label: "Thêm module Hồ sơ vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.work.tasks",
    category: "Menu WORKPLACE",
    label: "Thêm module Công việc thường vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.work.projects",
    category: "Menu WORKPLACE",
    label: "Thêm module Dự án vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.work.processes",
    category: "Menu WORKPLACE",
    label: "Thêm module Quy trình vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.work.timesheets",
    category: "Menu WORKPLACE",
    label: "Thêm module Timesheet vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.work.documents",
    category: "Menu WORKPLACE",
    label: "Thêm module Tài liệu vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.hrm.dashboard",
    category: "Menu HRM",
    label: "Thêm module Dashboard HCNS vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.hrm.employees",
    category: "Menu HRM",
    label: "Thêm module Hồ sơ nhân sự vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.hrm.contracts",
    category: "Menu HRM",
    label: "Thêm module Hợp đồng lao động vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.hrm.recruitment",
    category: "Menu HRM",
    label: "Thêm module Tuyển dụng vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.hrm.performance",
    category: "Menu HRM",
    label: "Thêm module Đánh giá vào sidebar",
    adminOnly: false
  },
  {
    key: "menu.admin.console",
    category: "Menu Quản trị",
    label: "Thêm module Quản trị vào sidebar",
    adminOnly: true
  },
  {
    key: "menu.admin.settings",
    category: "Menu Quản trị",
    label: "Thêm module Cấu hình vào sidebar",
    adminOnly: true
  },
  // Detail permission action selections persisted from group/account editors.
  {
    key: "permission.hrm-employees.manage",
    category: "Chi ti?t quy?n",
    label: "hrm-employees manage",
    adminOnly: false
  },
  {
    key: "permission.hrm-employees.view",
    category: "Chi ti?t quy?n",
    label: "hrm-employees view",
    adminOnly: false
  },
  {
    key: "permission.hrm-employees.create",
    category: "Chi ti?t quy?n",
    label: "hrm-employees create",
    adminOnly: false
  },
  {
    key: "permission.hrm-contracts.manage",
    category: "Chi ti?t quy?n",
    label: "hrm-contracts manage",
    adminOnly: false
  },
  {
    key: "permission.hrm-contracts.view",
    category: "Chi ti?t quy?n",
    label: "hrm-contracts view",
    adminOnly: false
  },
  {
    key: "permission.hrm-contracts.create",
    category: "Chi ti?t quy?n",
    label: "hrm-contracts create",
    adminOnly: false
  },
  {
    key: "permission.hrm-decisions.manage",
    category: "Chi ti?t quy?n",
    label: "hrm-decisions manage",
    adminOnly: false
  },
  {
    key: "permission.hrm-decisions.view",
    category: "Chi ti?t quy?n",
    label: "hrm-decisions view",
    adminOnly: false
  },
  {
    key: "permission.hrm-decisions.create",
    category: "Chi ti?t quy?n",
    label: "hrm-decisions create",
    adminOnly: false
  },
  {
    key: "permission.recruitment-proposals.manage",
    category: "Chi ti?t quy?n",
    label: "recruitment-proposals manage",
    adminOnly: false
  },
  {
    key: "permission.recruitment-proposals.view",
    category: "Chi ti?t quy?n",
    label: "recruitment-proposals view",
    adminOnly: false
  },
  {
    key: "permission.recruitment-proposals.create",
    category: "Chi ti?t quy?n",
    label: "recruitment-proposals create",
    adminOnly: false
  },
  {
    key: "permission.recruitment-pipeline.manage",
    category: "Chi ti?t quy?n",
    label: "recruitment-pipeline manage",
    adminOnly: false
  },
  {
    key: "permission.recruitment-pipeline.view",
    category: "Chi ti?t quy?n",
    label: "recruitment-pipeline view",
    adminOnly: false
  },
  {
    key: "permission.recruitment-pipeline.create",
    category: "Chi ti?t quy?n",
    label: "recruitment-pipeline create",
    adminOnly: false
  },
  {
    key: "permission.recruitment-care.manage",
    category: "Chi ti?t quy?n",
    label: "recruitment-care manage",
    adminOnly: false
  },
  {
    key: "permission.recruitment-care.view",
    category: "Chi ti?t quy?n",
    label: "recruitment-care view",
    adminOnly: false
  },
  {
    key: "permission.recruitment-care.create",
    category: "Chi ti?t quy?n",
    label: "recruitment-care create",
    adminOnly: false
  },
  {
    key: "permission.attendance.manage",
    category: "Chi ti?t quy?n",
    label: "attendance manage",
    adminOnly: false
  },
  {
    key: "permission.attendance.view",
    category: "Chi ti?t quy?n",
    label: "attendance view",
    adminOnly: false
  },
  {
    key: "permission.attendance.create",
    category: "Chi ti?t quy?n",
    label: "attendance create",
    adminOnly: false
  },
  {
    key: "permission.attendance-timesheets.manage",
    category: "Chi ti?t quy?n",
    label: "attendance-timesheets manage",
    adminOnly: false
  },
  {
    key: "permission.attendance-timesheets.view",
    category: "Chi ti?t quy?n",
    label: "attendance-timesheets view",
    adminOnly: false
  },
  {
    key: "permission.attendance-timesheets.create",
    category: "Chi ti?t quy?n",
    label: "attendance-timesheets create",
    adminOnly: false
  },
  {
    key: "permission.payroll.manage",
    category: "Chi ti?t quy?n",
    label: "payroll manage",
    adminOnly: false
  },
  {
    key: "permission.payroll.view",
    category: "Chi ti?t quy?n",
    label: "payroll view",
    adminOnly: false
  },
  {
    key: "permission.payroll.create",
    category: "Chi ti?t quy?n",
    label: "payroll create",
    adminOnly: false
  },
  {
    key: "permission.payroll-types.manage",
    category: "Chi ti?t quy?n",
    label: "payroll-types manage",
    adminOnly: false
  },
  {
    key: "permission.payroll-types.view",
    category: "Chi ti?t quy?n",
    label: "payroll-types view",
    adminOnly: false
  },
  {
    key: "permission.payroll-types.create",
    category: "Chi ti?t quy?n",
    label: "payroll-types create",
    adminOnly: false
  },
  {
    key: "permission.requests.manage",
    category: "Chi ti?t quy?n",
    label: "requests manage",
    adminOnly: false
  },
  {
    key: "permission.requests.view",
    category: "Chi ti?t quy?n",
    label: "requests view",
    adminOnly: false
  },
  {
    key: "permission.requests.create",
    category: "Chi ti?t quy?n",
    label: "requests create",
    adminOnly: false
  },
  {
    key: "permission.approvals.manage",
    category: "Chi ti?t quy?n",
    label: "approvals manage",
    adminOnly: false
  },
  {
    key: "permission.approvals.view",
    category: "Chi ti?t quy?n",
    label: "approvals view",
    adminOnly: false
  },
  {
    key: "permission.approvals.create",
    category: "Chi ti?t quy?n",
    label: "approvals create",
    adminOnly: false
  },
  {
    key: "permission.assets.manage",
    category: "Chi ti?t quy?n",
    label: "assets manage",
    adminOnly: false
  },
  {
    key: "permission.assets.view",
    category: "Chi ti?t quy?n",
    label: "assets view",
    adminOnly: false
  },
  {
    key: "permission.assets.create",
    category: "Chi ti?t quy?n",
    label: "assets create",
    adminOnly: false
  },
  {
    key: "permission.insurance.manage",
    category: "Chi ti?t quy?n",
    label: "insurance manage",
    adminOnly: false
  },
  {
    key: "permission.insurance.view",
    category: "Chi ti?t quy?n",
    label: "insurance view",
    adminOnly: false
  },
  {
    key: "permission.insurance.create",
    category: "Chi ti?t quy?n",
    label: "insurance create",
    adminOnly: false
  },
  {
    key: "permission.calendar-events.manage",
    category: "Chi ti?t quy?n",
    label: "calendar-events manage",
    adminOnly: false
  },
  {
    key: "permission.calendar-events.view",
    category: "Chi ti?t quy?n",
    label: "calendar-events view",
    adminOnly: false
  },
  {
    key: "permission.calendar-events.create",
    category: "Chi ti?t quy?n",
    label: "calendar-events create",
    adminOnly: false
  },
  {
    key: "permission.documents-company.manage",
    category: "Chi ti?t quy?n",
    label: "documents-company manage",
    adminOnly: false
  },
  {
    key: "permission.documents-company.view",
    category: "Chi ti?t quy?n",
    label: "documents-company view",
    adminOnly: false
  },
  {
    key: "permission.documents-company.create",
    category: "Chi ti?t quy?n",
    label: "documents-company create",
    adminOnly: false
  },
  {
    key: "permission.documents-personal.manage",
    category: "Chi ti?t quy?n",
    label: "documents-personal manage",
    adminOnly: false
  },
  {
    key: "permission.documents-personal.view",
    category: "Chi ti?t quy?n",
    label: "documents-personal view",
    adminOnly: false
  },
  {
    key: "permission.documents-personal.create",
    category: "Chi ti?t quy?n",
    label: "documents-personal create",
    adminOnly: false
  },
  {
    key: "permission.kpi-evaluation.manage",
    category: "Chi ti?t quy?n",
    label: "kpi-evaluation manage",
    adminOnly: false
  },
  {
    key: "permission.kpi-evaluation.view",
    category: "Chi ti?t quy?n",
    label: "kpi-evaluation view",
    adminOnly: false
  },
  {
    key: "permission.kpi-evaluation.create",
    category: "Chi ti?t quy?n",
    label: "kpi-evaluation create",
    adminOnly: false
  },
  {
    key: "permission.kpi-goals.manage",
    category: "Chi ti?t quy?n",
    label: "kpi-goals manage",
    adminOnly: false
  },
  {
    key: "permission.kpi-goals.view",
    category: "Chi ti?t quy?n",
    label: "kpi-goals view",
    adminOnly: false
  },
  {
    key: "permission.kpi-goals.create",
    category: "Chi ti?t quy?n",
    label: "kpi-goals create",
    adminOnly: false
  },
  {
    key: "permission.work-tasks.manage",
    category: "Chi ti?t quy?n",
    label: "work-tasks manage",
    adminOnly: false
  },
  {
    key: "permission.work-tasks.view",
    category: "Chi ti?t quy?n",
    label: "work-tasks view",
    adminOnly: false
  },
  {
    key: "permission.work-tasks.create",
    category: "Chi ti?t quy?n",
    label: "work-tasks create",
    adminOnly: false
  },
  {
    key: "permission.work-timesheet.manage",
    category: "Chi ti?t quy?n",
    label: "work-timesheet manage",
    adminOnly: false
  },
  {
    key: "permission.work-timesheet.view",
    category: "Chi ti?t quy?n",
    label: "work-timesheet view",
    adminOnly: false
  },
  {
    key: "permission.work-timesheet.create",
    category: "Chi ti?t quy?n",
    label: "work-timesheet create",
    adminOnly: false
  },
  {
    key: "permission.work-projects.manage",
    category: "Chi ti?t quy?n",
    label: "work-projects manage",
    adminOnly: false
  },
  {
    key: "permission.work-projects.view",
    category: "Chi ti?t quy?n",
    label: "work-projects view",
    adminOnly: false
  },
  {
    key: "permission.work-projects.create",
    category: "Chi ti?t quy?n",
    label: "work-projects create",
    adminOnly: false
  },
  {
    key: "permission.performance-reviews.manage",
    category: "Chi ti?t quy?n",
    label: "performance-reviews manage",
    adminOnly: false
  },
  {
    key: "permission.performance-reviews.view",
    category: "Chi ti?t quy?n",
    label: "performance-reviews view",
    adminOnly: false
  },
  {
    key: "permission.performance-reviews.create",
    category: "Chi ti?t quy?n",
    label: "performance-reviews create",
    adminOnly: false
  },
  {
    key: "permission.digital-signatures.manage",
    category: "Chi ti?t quy?n",
    label: "digital-signatures manage",
    adminOnly: false
  },
  {
    key: "permission.digital-signatures.view",
    category: "Chi ti?t quy?n",
    label: "digital-signatures view",
    adminOnly: false
  },
  {
    key: "permission.digital-signatures.create",
    category: "Chi ti?t quy?n",
    label: "digital-signatures create",
    adminOnly: false
  },
  {
    key: "permission.digital-signature-records.manage",
    category: "Chi ti?t quy?n",
    label: "digital-signature-records manage",
    adminOnly: false
  },
  {
    key: "permission.digital-signature-records.view",
    category: "Chi ti?t quy?n",
    label: "digital-signature-records view",
    adminOnly: false
  },
  {
    key: "permission.digital-signature-records.create",
    category: "Chi ti?t quy?n",
    label: "digital-signature-records create",
    adminOnly: false
  },
  {
    key: "permission.reports.manage",
    category: "Chi ti?t quy?n",
    label: "reports manage",
    adminOnly: false
  },
  {
    key: "permission.reports.view",
    category: "Chi ti?t quy?n",
    label: "reports view",
    adminOnly: false
  },
  {
    key: "permission.reports.create",
    category: "Chi ti?t quy?n",
    label: "reports create",
    adminOnly: false
  },
  {
    key: "permission.reports-dashboard.manage",
    category: "Chi ti?t quy?n",
    label: "reports-dashboard manage",
    adminOnly: false
  },
  {
    key: "permission.reports-dashboard.view",
    category: "Chi ti?t quy?n",
    label: "reports-dashboard view",
    adminOnly: false
  },
  {
    key: "permission.reports-dashboard.create",
    category: "Chi ti?t quy?n",
    label: "reports-dashboard create",
    adminOnly: false
  },
  {
    key: "permission.social-groups.manage",
    category: "Chi ti?t quy?n",
    label: "social-groups manage",
    adminOnly: false
  },
  {
    key: "permission.social-groups.view",
    category: "Chi ti?t quy?n",
    label: "social-groups view",
    adminOnly: false
  },
  {
    key: "permission.social-groups.create",
    category: "Chi ti?t quy?n",
    label: "social-groups create",
    adminOnly: false
  },
  {
    key: "permission.social-posts.manage",
    category: "Chi ti?t quy?n",
    label: "social-posts manage",
    adminOnly: false
  },
  {
    key: "permission.social-posts.view",
    category: "Chi ti?t quy?n",
    label: "social-posts view",
    adminOnly: false
  },
  {
    key: "permission.social-posts.create",
    category: "Chi ti?t quy?n",
    label: "social-posts create",
    adminOnly: false
  },
  {
    key: "permission.social-wall.manage",
    category: "Chi ti?t quy?n",
    label: "social-wall manage",
    adminOnly: false
  },
  {
    key: "permission.social-wall.view",
    category: "Chi ti?t quy?n",
    label: "social-wall view",
    adminOnly: false
  },
  {
    key: "permission.social-wall.create",
    category: "Chi ti?t quy?n",
    label: "social-wall create",
    adminOnly: false
  },
  {
    key: "permission.support-tickets.manage",
    category: "Chi ti?t quy?n",
    label: "support-tickets manage",
    adminOnly: false
  },
  {
    key: "permission.support-tickets.view",
    category: "Chi ti?t quy?n",
    label: "support-tickets view",
    adminOnly: false
  },
  {
    key: "permission.support-tickets.create",
    category: "Chi ti?t quy?n",
    label: "support-tickets create",
    adminOnly: false
  },
  {
    key: "permission.training.manage",
    category: "Chi ti?t quy?n",
    label: "training manage",
    adminOnly: false
  },
  {
    key: "permission.training.view",
    category: "Chi ti?t quy?n",
    label: "training view",
    adminOnly: false
  },
  {
    key: "permission.training.create",
    category: "Chi ti?t quy?n",
    label: "training create",
    adminOnly: false
  },
  {
    key: "permission.automation.manage",
    category: "Chi ti?t quy?n",
    label: "automation manage",
    adminOnly: false
  },
  {
    key: "permission.automation.view",
    category: "Chi ti?t quy?n",
    label: "automation view",
    adminOnly: false
  },
  {
    key: "permission.automation.create",
    category: "Chi ti?t quy?n",
    label: "automation create",
    adminOnly: false
  },
  {
    key: "permission.automation-alerts.manage",
    category: "Chi ti?t quy?n",
    label: "automation-alerts manage",
    adminOnly: false
  },
  {
    key: "permission.automation-alerts.view",
    category: "Chi ti?t quy?n",
    label: "automation-alerts view",
    adminOnly: false
  },
  {
    key: "permission.automation-alerts.create",
    category: "Chi ti?t quy?n",
    label: "automation-alerts create",
    adminOnly: false
  },
  {
    key: "permission.automation-approval-flow.manage",
    category: "Chi ti?t quy?n",
    label: "automation-approval-flow manage",
    adminOnly: false
  },
  {
    key: "permission.automation-approval-flow.view",
    category: "Chi ti?t quy?n",
    label: "automation-approval-flow view",
    adminOnly: false
  },
  {
    key: "permission.automation-approval-flow.create",
    category: "Chi ti?t quy?n",
    label: "automation-approval-flow create",
    adminOnly: false
  },
  {
    key: "permission.assistant-knowledge.manage",
    category: "Chi ti?t quy?n",
    label: "assistant-knowledge manage",
    adminOnly: false
  },
  {
    key: "permission.assistant-knowledge.view",
    category: "Chi ti?t quy?n",
    label: "assistant-knowledge view",
    adminOnly: false
  },
  {
    key: "permission.assistant-knowledge.create",
    category: "Chi ti?t quy?n",
    label: "assistant-knowledge create",
    adminOnly: false
  }
];

export const permissionGroups = [
  {
    id: "grp-directors",
    name: "Ban giám đốc",
    description: "Xem báo cáo tổng thể và duyệt các đơn từ quan trọng.",
    roleScope: "user",
    memberCount: 4,
    permissionKeys: ["reports.company.view", "approvals.critical.approve"]
  },
  {
    id: "grp-managers",
    name: "Trưởng phòng",
    description: "Quản lý nhân sự, công việc và phê duyệt trong bộ phận.",
    roleScope: "user",
    memberCount: 18,
    permissionKeys: [
      "employees.department.manage",
      "approvals.critical.approve",
      "tasks.assigned.update",
      "menu.user.attendance",
      "menu.user.requests",
      "menu.user.profile",
      "menu.work.tasks",
      "menu.hrm.dashboard",
      "menu.hrm.employees"
    ]
  },
  {
    id: "grp-employees",
    name: "Nhân viên",
    description: "Tạo đơn cá nhân, xem công việc được giao và cập nhật báo cáo.",
    roleScope: "user",
    memberCount: 176,
    permissionKeys: [
      "requests.personal.create",
      "tasks.assigned.update",
      "reports.personal.view",
      "menu.user.loans",
      "menu.user.attendance",
      "menu.user.requests",
      "menu.user.profile"
    ]
  }
];

export const userAccounts = [
  {
    id: "acc-001",
    employeeId: null,
    displayName: "Admin",
    email: "admin@helios.vn",
    role: "system_admin",
    permissionGroupId: null,
    status: "active",
    customPermissionsEnabled: false,
    customPermissionKeys: [],
    customPermissionNote: null,
    activatedAt: "2024-02-26T02:00:00.000Z",
    closedAt: null
  },
  {
    id: "acc-002",
    employeeId: "emp-002",
    displayName: "Nguyễn Hải Anh",
    email: "haianh@helios.vn",
    role: "user",
    permissionGroupId: "grp-managers",
    status: "active",
    customPermissionsEnabled: false,
    customPermissionKeys: [],
    customPermissionNote: null,
    activatedAt: "2023-09-01T02:00:00.000Z",
    closedAt: null
  },
  {
    id: "acc-003",
    employeeId: "emp-003",
    displayName: "Lê Minh Khang",
    email: "khanglm@helios.vn",
    role: "user",
    permissionGroupId: "grp-employees",
    status: "active",
    customPermissionsEnabled: false,
    customPermissionKeys: [],
    customPermissionNote: null,
    activatedAt: "2025-01-06T02:00:00.000Z",
    closedAt: null
  },
  {
    id: "acc-004",
    employeeId: null,
    displayName: "Trần Bảo Minh",
    email: "baominh@helios.vn",
    role: "user",
    permissionGroupId: "grp-employees",
    status: "pending_activation",
    customPermissionsEnabled: false,
    customPermissionKeys: [],
    customPermissionNote: null,
    activatedAt: null,
    closedAt: null
  },
  {
    id: "acc-005",
    employeeId: null,
    displayName: "Phạm Thanh Trúc",
    email: "tructp@helios.vn",
    role: "user",
    permissionGroupId: "grp-employees",
    status: "closed",
    customPermissionsEnabled: false,
    customPermissionKeys: [],
    customPermissionNote: null,
    activatedAt: "2024-06-10T02:00:00.000Z",
    closedAt: "2026-06-30T10:00:00.000Z"
  }
];

export const systemSettingItems = [
  {
    id: "org-chart",
    tier: "system",
    category: "Quản trị Tổ chức & Nhân sự",
    title: "Sơ đồ tổ chức",
    summary: "Khai báo chi nhánh, phòng ban và sơ đồ phân cấp cha/con.",
    owner: "HR Admin",
    status: "configured",
    href: "/admin/settings/org-chart",
    controls: ["Chi nhánh", "Phòng ban", "Cấp cha/con", "Sơ đồ"]
  },
  {
    id: "positions",
    tier: "system",
    category: "Quản trị Tổ chức & Nhân sự",
    title: "Vị trí & chức vụ",
    summary: "Định nghĩa danh mục vị trí công việc và chức vụ để gán vào hồ sơ nhân sự.",
    owner: "HR Admin",
    status: "configured",
    href: "/admin/settings/job-positions",
    controls: ["Vị trí", "Chức vụ", "Cấp bậc", "Hồ sơ"]
  },
  {
    id: "user-accounts",
    tier: "system",
    category: "Quản trị Tổ chức & Nhân sự",
    title: "Tài khoản người dùng",
    summary: "Quản lý danh sách người dùng, kích hoạt, khóa tài khoản và đặt lại mật khẩu.",
    owner: "IT Admin",
    status: "configured",
    href: "/admin/settings/accounts",
    controls: ["Danh sách", "Kích hoạt", "Khóa", "Reset mật khẩu"]
  },
  {
    id: "device-auth",
    tier: "system",
    category: "Quản trị Tổ chức & Nhân sự",
    title: "Xác thực thiết bị",
    summary: "Phê duyệt thiết bị di động được phép chấm công GPS.",
    owner: "HR Ops",
    status: "needs_review",
    href: "/admin/settings/accounts/device-auth",
    controls: ["Thiết bị", "GPS", "Phê duyệt", "Thu hồi"]
  },
  {
    id: "permission-groups",
    tier: "system",
    category: "Phân quyền",
    title: "Nhóm người dùng",
    summary: "Tạo nhóm Ban giám đốc, Kế toán, Nhân viên và các nhóm vận hành khác.",
    owner: "System Admin",
    status: "configured",
    href: "/admin/settings/accounts/groups",
    controls: ["Nhóm", "Vai trò", "Quyền", "Thành viên"]
  },
  {
    id: "detailed-permissions",
    tier: "system",
    category: "Phân quyền",
    title: "Quyền chi tiết",
    summary: "Gán quyền xem, thêm, sửa, xóa, quản lý cho từng nhóm hoặc cá nhân trên từng đối tượng.",
    owner: "System Admin",
    status: "configured",
    href: "/admin/settings/accounts/permissions",
    controls: ["Xem", "Thêm", "Sửa", "Xóa", "Quản lý"]
  },
  {
    id: "intranet-branding",
    tier: "system",
    category: "Cấu hình Hệ thống chung",
    title: "Mạng nội bộ",
    summary: "Thay đổi logo, màu giao diện, bảng tin và ẩn/hiện thông tin cá nhân như ngày sinh.",
    owner: "Internal Comms",
    status: "configured",
    href: "/admin/settings/intranet",
    controls: ["Logo", "Màu sắc", "Bảng tin", "Ngày sinh"]
  },
  {
    id: "security-policy",
    tier: "system",
    category: "Cấu hình Hệ thống chung",
    title: "Bảo mật",
    summary: "Cài đặt độ khó mật khẩu, OTP/2FA, SSO và chính sách phiên đăng nhập.",
    owner: "Security",
    status: "needs_review",
    controls: ["Mật khẩu", "OTP", "2FA", "SSO"]
  },
  {
    id: "company-info",
    tier: "system",
    category: "Cấu hình Hệ thống chung",
    title: "Thông tin doanh nghiệp",
    summary: "Cập nhật tên công ty, địa chỉ, mã số thuế và thông tin pháp lý.",
    owner: "Finance",
    status: "needs_review",
    href: "/admin/settings/company-info",
    controls: ["Tên công ty", "Địa chỉ", "Mã số thuế", "Pháp lý"]
  },
  {
    id: "currency-region",
    tier: "system",
    category: "Cấu hình Hệ thống chung",
    title: "Tiền tệ & khu vực",
    summary: "Thiết lập tiền tệ chính, định dạng ngày tháng và múi giờ làm việc.",
    owner: "IT Admin",
    status: "configured",
    controls: ["Tiền tệ", "Ngày tháng", "Múi giờ", "Khu vực"]
  },
  {
    id: "smtp",
    tier: "system",
    category: "Kết nối & Giao tiếp",
    title: "Cấu hình Email SMTP",
    summary: "Cài đặt server email gửi thông báo, phiếu lương, hợp đồng cho nhân viên và khách hàng.",
    owner: "IT Admin",
    status: "needs_review",
    href: "/apps/app-settings-integration-mail",
    controls: ["SMTP", "Email gửi đi", "Phiếu lương", "Hợp đồng"]
  },
  {
    id: "message-templates",
    tier: "system",
    category: "Kết nối & Giao tiếp",
    title: "Mẫu Email/SMS/Zalo",
    summary: "Thiết lập mẫu tự động cho sinh nhật, duyệt đơn và xác nhận đơn hàng.",
    owner: "Internal Comms",
    status: "configured",
    controls: ["Email", "SMS", "Zalo", "Mẫu tự động"]
  },
  {
    id: "system-open-api",
    tier: "system",
    category: "Kết nối & Giao tiếp",
    title: "Open API",
    summary: "Khởi tạo Access Key để kết nối với website, kế toán và phần mềm bên thứ ba.",
    owner: "IT Admin",
    status: "configured",
    controls: ["Access Key", "Website", "Kế toán", "Tích hợp"]
  },
  {
    id: "system-audit-log",
    tier: "system",
    category: "Giám sát & Đối soát",
    title: "Lịch sử hệ thống",
    summary: "Truy vết ai đã sửa gì, vào lúc nào để đảm bảo minh bạch dữ liệu.",
    owner: "Security",
    status: "configured",
    controls: ["Người thao tác", "Dữ liệu", "Thời gian", "IP"]
  },
  {
    id: "system-reconciliation",
    tier: "system",
    category: "Giám sát & Đối soát",
    title: "Thông tin đối soát",
    summary: "Theo dõi dung lượng, tài khoản hoạt động và hóa đơn thanh toán dịch vụ.",
    owner: "Finance",
    status: "needs_review",
    controls: ["Dung lượng", "Tài khoản", "Hóa đơn", "Gia hạn"]
  }
];

export const moduleSettingGroups = [
  {
    id: "hrm",
    module: "HRM",
    summary: "Thiết lập luật nhân sự, chấm công, lương và đánh giá.",
    status: "configured",
    settings: [
      {
        id: "hrm-dashboard-widgets",
        tier: "module",
        category: "Dashboard",
        title: "Dashboard HCNS & widget hiển thị",
        summary: "Cấu hình nhóm HCNS được xem widget nào trên dashboard riêng.",
        owner: "System Admin",
        status: "configured",
        controls: ["Chấm công", "Đơn từ", "Hợp đồng", "BI HRM"]
      },
      {
        id: "hrm-requests",
        tier: "module",
        category: "Đơn từ",
        title: "Loại đơn và quy trình duyệt",
        summary: "Định nghĩa nghỉ phép, tăng ca, công tác và duyệt nhiều cấp.",
        owner: "HR Ops",
        status: "configured",
        controls: ["Loại đơn", "Duyệt nhiều cấp", "Người thay thế", "SLA"]
      },
      {
        id: "hrm-attendance",
        tier: "module",
        category: "Chấm công",
        title: "Ca làm, công chuẩn và thiết bị",
        summary: "Cài đặt ca làm, bảng phân ca, công chuẩn tháng, máy chấm công và GPS.",
        owner: "HR Ops",
        status: "needs_review",
        controls: ["Ca làm", "Phân ca", "Công chuẩn", "GPS"]
      },
      {
        id: "hrm-payroll",
        tier: "module",
        category: "Tiền lương",
        title: "Thành phần và công thức lương",
        summary: "Thiết lập thành phần lương, công thức Excel-like, bảo hiểm và thuế TNCN.",
        owner: "Payroll",
        status: "needs_review",
        controls: ["Thành phần", "Công thức", "BHXH", "Thuế TNCN"]
      },
      {
        id: "hrm-performance",
        tier: "module",
        category: "KPI/OKR",
        title: "Bộ chỉ số và kỳ đánh giá",
        summary: "Quản lý chỉ số đánh giá, trọng số, chu kỳ và kết quả review.",
        owner: "HRBP",
        status: "planned",
        controls: ["Chỉ số", "Trọng số", "Kỳ đánh giá", "Review"]
      }
    ]
  },
  {
    id: "work",
    module: "WORK",
    summary: "Thiết lập công việc, dự án, quy trình tự động và kho tài liệu.",
    status: "planned",
    settings: [
      {
        id: "work-statuses",
        tier: "module",
        category: "Công việc",
        title: "Trạng thái và loại dự án",
        summary: "Cấu hình To do, Doing, Done, loại dự án và mẫu workflow tự động.",
        owner: "PMO",
        status: "planned",
        controls: ["Trạng thái", "Loại dự án", "Workflow", "Automation"]
      },
      {
        id: "work-documents",
        tier: "module",
        category: "Tài liệu",
        title: "Kho tài liệu và thư mục",
        summary: "Quản lý thư mục, phân quyền truy cập và chính sách chia sẻ tài liệu.",
        owner: "Admin",
        status: "planned",
        controls: ["Thư mục", "Phân quyền", "Chia sẻ", "Lưu trữ"]
      }
    ]
  },
  {
    id: "crm",
    module: "CRM",
    summary: "Thiết lập khách hàng, pipeline bán hàng, phê duyệt và kho.",
    status: "planned",
    settings: [
      {
        id: "crm-customer",
        tier: "module",
        category: "Khách hàng",
        title: "Nhóm, nguồn và sales pipeline",
        summary: "Cấu hình nhóm khách hàng, nguồn khách hàng và quy trình bán hàng.",
        owner: "Sales Ops",
        status: "planned",
        controls: ["Nhóm", "Nguồn", "Pipeline", "Stage"]
      },
      {
        id: "crm-approvals",
        tier: "module",
        category: "Bán hàng",
        title: "Duyệt báo giá, đơn hàng, hợp đồng",
        summary: "Thiết lập quy trình duyệt chứng từ bán hàng và điều kiện phê duyệt.",
        owner: "Sales Ops",
        status: "planned",
        controls: ["Báo giá", "Đơn hàng", "Hợp đồng", "Điều kiện"]
      },
      {
        id: "crm-inventory",
        tier: "module",
        category: "Kho",
        title: "Kho hàng và tồn kho",
        summary: "Cấu hình kho, định mức tồn và quy trình nhập/xuất kho.",
        owner: "Operations",
        status: "planned",
        controls: ["Kho", "Tồn tối thiểu", "Nhập kho", "Xuất kho"]
      }
    ]
  }
];

export const operationSettingItems = [
  {
    id: "reconciliation",
    tier: "operations",
    category: "Đối soát",
    title: "Thông tin đối soát",
    summary: "Theo dõi số người dùng thực tế, hóa đơn và lịch sử gia hạn dịch vụ.",
    owner: "Finance",
    status: "configured",
    controls: ["Người dùng", "Hóa đơn", "Gia hạn", "Thanh toán"]
  },
  {
    id: "audit-log",
    tier: "operations",
    category: "Log",
    title: "Lịch sử hệ thống",
    summary: "Truy vết thao tác của người dùng trên dữ liệu quan trọng.",
    owner: "Security",
    status: "configured",
    controls: ["Người thao tác", "Đối tượng", "Trước/Sau", "IP"]
  },
  {
    id: "import-export",
    tier: "operations",
    category: "Dữ liệu",
    title: "Import/Export Excel",
    summary: "Cấp quyền hoặc thực hiện đổ dữ liệu lớn cho nhân sự và khách hàng.",
    owner: "Data Ops",
    status: "needs_review",
    controls: ["Import", "Export", "Template", "Kiểm tra lỗi"]
  },
  {
    id: "open-api",
    tier: "operations",
    category: "Tích hợp",
    title: "Open API",
    summary: "Khởi tạo mã bảo mật và quản lý kết nối với kế toán, website và phần mềm khác.",
    owner: "IT Admin",
    status: "configured",
    controls: ["API key", "Webhook", "Kế toán", "Website"]
  }
];

export const adminOperationEvents = [
  {
    id: "evt-001",
    time: "10:15 10/07/2026",
    actor: "Đặng Đình Dũng",
    action: "Cập nhật quyền Open API",
    target: "Tài khoản acc-001",
    severity: "info"
  },
  {
    id: "evt-002",
    time: "09:20 10/07/2026",
    actor: "Nguyễn Hải Anh",
    action: "Import danh sách nhân sự",
    target: "People Operations",
    severity: "warning"
  },
  {
    id: "evt-003",
    time: "17:45 09/07/2026",
    actor: "System",
    action: "Khóa phiên đăng nhập nghi ngờ",
    target: "Thiết bị chưa duyệt",
    severity: "critical"
  }
];

export const departments = [
  {
    id: "org-company-srg",
    code: "SRG-000",
    name: "SRG",
    headId: null,
    parentId: null,
    permissionStructure: "company",
    departmentType: "company",
    businessUnit: null,
    description: "Đơn vị gốc của toàn bộ cây tổ chức SRG.",
    isManagementUnit: true
  },
  {
    id: "org-executive-board",
    code: "SRG-001",
    name: "Ban Giám Đốc",
    headId: null,
    parentId: "org-company-srg",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "management",
    description: "Ban điều hành công ty.",
    isManagementUnit: true
  },
  {
    id: "org-helios",
    code: "SRG-002",
    name: "Helios",
    headId: null,
    parentId: "org-company-srg",
    permissionStructure: "branch",
    departmentType: "branch",
    businessUnit: "helios",
    description: "Khối kinh doanh Helios.",
    isManagementUnit: true
  },
  {
    id: "org-helios-hr",
    code: "SRG-002-001",
    name: "Phòng HCNS",
    headId: "emp-002",
    parentId: "org-helios",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "hr",
    description: "Phụ trách hành chính và nhân sự của Helios.",
    isManagementUnit: false
  },
  {
    id: "org-helios-accounting",
    code: "SRG-002-002",
    name: "Phòng Kế toán",
    headId: null,
    parentId: "org-helios",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "accounting",
    description: "Phụ trách kế toán và kiểm soát tài chính của Helios.",
    isManagementUnit: false
  },
  {
    id: "org-helios-media",
    code: "SRG-002-003",
    name: "Media",
    headId: null,
    parentId: "org-helios",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "marketing",
    description: "Phụ trách nội dung hình ảnh và truyền thông.",
    isManagementUnit: false
  },
  {
    id: "org-helios-product",
    code: "SRG-002-004",
    name: "Phòng Phát triển sản phẩm",
    headId: "emp-001",
    parentId: "org-helios",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "product",
    description: "Nghiên cứu và phát triển sản phẩm.",
    isManagementUnit: false
  },
  {
    id: "org-helios-marketing",
    code: "SRG-002-005",
    name: "Phòng MKT",
    headId: null,
    parentId: "org-helios",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "marketing",
    description: "Phụ trách marketing cho khối Helios.",
    isManagementUnit: false
  },
  {
    id: "org-helios-global",
    code: "SRG-002-006",
    name: "Global",
    headId: null,
    parentId: "org-helios",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "business",
    description: "Phụ trách hoạt động kinh doanh quốc tế.",
    isManagementUnit: false
  },
  {
    id: "org-helios-warehouse",
    code: "SRG-002-007",
    name: "Kho vận",
    headId: null,
    parentId: "org-helios",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "operations",
    description: "Phụ trách kho và vận chuyển hàng hóa.",
    isManagementUnit: false
  },
  {
    id: "org-helios-production",
    code: "SRG-002-008",
    name: "Xưởng Sản xuất",
    headId: null,
    parentId: "org-helios",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "operations",
    description: "Đơn vị sản xuất thuộc Helios.",
    isManagementUnit: false
  },
  {
    id: "org-helios-assistant",
    code: "SRG-002-009",
    name: "Trợ lý",
    headId: null,
    parentId: "org-helios",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "management",
    description: "Bộ phận trợ lý và hỗ trợ điều hành.",
    isManagementUnit: false
  },
  {
    id: "org-helios-supply",
    code: "SRG-002-010",
    name: "Phòng Cung ứng",
    headId: null,
    parentId: "org-helios",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "operations",
    description: "Phụ trách mua hàng và cung ứng.",
    isManagementUnit: false
  },
  {
    id: "org-helios-back-office",
    code: "SRG-002-011",
    name: "Back Office",
    headId: null,
    parentId: "org-helios",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "operations",
    description: "Bộ phận hỗ trợ vận hành nội bộ.",
    isManagementUnit: false
  },
  {
    id: "org-helios-sales",
    code: "SRG-002-012",
    name: "Phòng Bán hàng",
    headId: null,
    parentId: "org-helios",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "sales",
    description: "Quản lý các kênh và điểm bán hàng của Helios.",
    isManagementUnit: true
  },
  {
    id: "org-helios-sales-online",
    code: "SRG-002-012-001",
    name: "Phòng Bán hàng online",
    headId: "emp-003",
    parentId: "org-helios-sales",
    permissionStructure: "branch",
    departmentType: "branch",
    businessUnit: "sales",
    description: "Kênh bán hàng trực tuyến của Helios.",
    isManagementUnit: false
  },
  {
    id: "org-helios-store-le-thanh-nghi",
    code: "SRG-002-012-002",
    name: "CH Lê Thanh Nghị",
    headId: null,
    parentId: "org-helios-sales",
    permissionStructure: "branch",
    departmentType: "branch",
    businessUnit: "sales",
    description: "Cửa hàng Helios tại Lê Thanh Nghị.",
    isManagementUnit: false
  },
  {
    id: "org-helios-store-nguyen-trai",
    code: "SRG-002-012-003",
    name: "CH Nguyễn Trãi",
    headId: null,
    parentId: "org-helios-sales",
    permissionStructure: "branch",
    departmentType: "branch",
    businessUnit: "sales",
    description: "Cửa hàng Helios tại Nguyễn Trãi.",
    isManagementUnit: false
  },
  {
    id: "org-helios-store-ba-hat",
    code: "SRG-002-012-004",
    name: "CH Bà Hạt",
    headId: null,
    parentId: "org-helios-sales",
    permissionStructure: "branch",
    departmentType: "branch",
    businessUnit: "sales",
    description: "Cửa hàng Helios tại Bà Hạt.",
    isManagementUnit: false
  },
  {
    id: "org-helios-store-new-playground",
    code: "SRG-002-012-005",
    name: "The New Playground",
    headId: null,
    parentId: "org-helios-sales",
    permissionStructure: "branch",
    departmentType: "branch",
    businessUnit: "sales",
    description: "Điểm bán Helios tại The New Playground.",
    isManagementUnit: false
  },
  {
    id: "org-helios-store-nguyen-gia-tri",
    code: "SRG-002-012-006",
    name: "CH Nguyễn Gia Trí",
    headId: null,
    parentId: "org-helios-sales",
    permissionStructure: "branch",
    departmentType: "branch",
    businessUnit: "sales",
    description: "Cửa hàng Helios tại Nguyễn Gia Trí.",
    isManagementUnit: false
  },
  {
    id: "org-ofthesun",
    code: "SRG-003",
    name: "Ofthesun",
    headId: null,
    parentId: "org-company-srg",
    permissionStructure: "branch",
    departmentType: "branch",
    businessUnit: "ofthesun",
    description: "Khối kinh doanh Ofthesun.",
    isManagementUnit: true
  },
  {
    id: "org-ofthesun-marketing",
    code: "SRG-003-001",
    name: "Phòng MKT",
    headId: null,
    parentId: "org-ofthesun",
    permissionStructure: "department",
    departmentType: "department",
    businessUnit: "marketing",
    description: "Phụ trách marketing cho Ofthesun.",
    isManagementUnit: false
  },
  {
    id: "org-ofthesun-store-nguyen-viet-xuan",
    code: "SRG-003-002",
    name: "CH Nguyễn Viết Xuân",
    headId: null,
    parentId: "org-ofthesun",
    permissionStructure: "branch",
    departmentType: "branch",
    businessUnit: "sales",
    description: "Cửa hàng Ofthesun tại Nguyễn Viết Xuân.",
    isManagementUnit: false
  },
  {
    id: "org-mdj",
    code: "SRG-004",
    name: "MDJ",
    headId: null,
    parentId: "org-company-srg",
    permissionStructure: "branch",
    departmentType: "branch",
    businessUnit: "mdj",
    description: "Khối kinh doanh MDJ.",
    isManagementUnit: true
  }
];

export const contracts = [
  {
    id: "ctr-001",
    employeeId: "emp-001",
    type: "indefinite",
    startDate: "2024-03-15",
    endDate: null,
    status: "active"
  },
  {
    id: "ctr-002",
    employeeId: "emp-002",
    type: "fixed_term",
    startDate: "2025-09-01",
    endDate: "2026-08-31",
    status: "renewal_due"
  }
];

export const posts = [
  {
    id: "post-001",
    authorId: "emp-002",
    scope: "company",
    title: "Thông báo cập nhật chính sách hàng hóa vòng tay ngày 06/07/2026",
    body: "Các phòng ban bán hàng, marketing và kho vận cập nhật quy trình tư vấn, đóng gói và bàn giao.",
    reactions: 1,
    comments: 0,
    requiresAck: true,
    createdAt: "2026-07-06T04:01:00.000Z"
  },
  {
    id: "post-002",
    authorId: "emp-002",
    scope: "department",
    title: "Thông báo thay đổi sản phẩm ra mắt ngày 07/07/2026",
    body: "Phòng Marketing cập nhật nội dung, phòng bán hàng thay đổi kịch bản tư vấn.",
    reactions: 8,
    comments: 3,
    requiresAck: false,
    createdAt: "2026-07-04T02:36:00.000Z"
  }
];

export const announcements = [
  {
    id: "ann-001",
    title: "Điều chuyển vị trí",
    audience: "operations",
    readRate: 89,
    publishedAt: "2026-04-11T07:31:00.000Z"
  },
  {
    id: "ann-002",
    title: "Update v.v Nhân sự mua hàng nội bộ",
    audience: "company",
    readRate: 76,
    publishedAt: "2026-04-06T08:33:00.000Z"
  }
];

export const approvals = [
  {
    id: "apr-001",
    type: "leave_request",
    ownerId: "emp-002",
    ownerName: "Nguyễn Hải Anh",
    detail: "Nghỉ 1 ngày, còn 6 ngày phép",
    status: "pending",
    priority: "high",
    dueAt: "2026-07-09"
  },
  {
    id: "apr-002",
    type: "attendance_adjustment",
    ownerId: "emp-003",
    ownerName: "Lê Minh Khang",
    detail: "Bổ sung check-out 18:02",
    status: "pending",
    priority: "normal",
    dueAt: "2026-07-10"
  }
];

export const leaveRequests = [
  {
    id: "leave-001",
    employeeId: "emp-002",
    employeeName: "Nguyễn Hải Anh",
    type: "annual_leave",
    fromDate: "2026-07-10",
    toDate: "2026-07-10",
    totalDays: 1,
    status: "pending_manager",
    remainingBalance: 6
  },
  {
    id: "leave-002",
    employeeId: "emp-003",
    employeeName: "Lê Minh Khang",
    type: "business_trip",
    fromDate: "2026-07-14",
    toDate: "2026-07-15",
    totalDays: 2,
    status: "approved",
    remainingBalance: 9
  }
];

export const payrollCycles = [
  {
    id: "pay-2026-06",
    name: "Lương tháng 06/2026",
    status: "reviewing",
    employeeCount: 200,
    grossAmount: 4250000000,
    lockedAttendanceAt: "2026-07-03T10:00:00.000Z"
  }
];

export const reports = {
  headcount: 200,
  attendanceRate: 0.96,
  pendingApprovals: 18,
  announcementReadRate: 0.86,
  turnoverThisQuarter: 0.035
};

export const notifications = [
  {
    id: "noti-001",
    userId: "emp-001",
    event: "approval.changed",
    title: "Đơn nghỉ phép cần duyệt",
    readAt: null,
    createdAt: "2026-07-09T02:00:00.000Z"
  }
];
