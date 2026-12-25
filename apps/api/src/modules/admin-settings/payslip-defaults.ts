// Shared by the editor and notification worker. Sample amounts belong only in the editor.
function slip(
  subject: string,
  branch: string,
  department: string,
  heading: string,
  employee: string,
  position: string,
  footer: string,
) {
  return {
    subject: subject + " {month}/{year}",
    heading: `<h2>Helios Office</h2><p>${branch} {branch}</p><p>${department} {department}</p>`,
    html: `<h2>${heading}</h2><p>${employee} {full_name}</p><p>${position} {position}</p>`,
    footer: `<p>${footer}</p>`,
  };
}
export const slipDefaults = new Map([
  [
    "vi",
    slip(
      "PHIẾU LƯƠNG THÁNG",
      "Chi nhánh:",
      "Phòng ban:",
      "Bảng lương tổng hợp tháng {month}",
      "Nhân viên:",
      "Vị trí:",
      "Nếu có thắc mắc, vui lòng liên hệ bộ phận HCNS để được giải quyết.",
    ),
  ],
  [
    "en",
    slip(
      "SALARY STATEMENT",
      "Branch:",
      "Department:",
      "PAYSLIP",
      "Employee:",
      "Position:",
      "If you have any questions, please contact the HR department for assistance.",
    ),
  ],
  ["zh", slip("工资单", "分行：", "部门:", "月度薪资汇总表 {month}", "员工:", "职位:", "如有疑问，请联系人力资源部处理。")],
  [
    "ja",
    slip(
      "給与明細",
      "支店：",
      "部署：",
      "月次給与明細 {month}",
      "従業員:",
      "役職:",
      "ご不明点がございましたら、人事総務部までお問い合わせください。",
    ),
  ],
  [
    "ru",
    slip(
      "Расчетный лист",
      "Филиал:",
      "Отдел:",
      "Сводная ведомость за месяц {month}",
      "Сотрудник:",
      "Должность:",
      "Если есть вопросы, пожалуйста, свяжитесь с отделом кадров для решения.",
    ),
  ],
]);

export function slipLanguage(value: unknown) {
  const key = typeof value === "string" ? value.trim().toLowerCase().split(/[-_]/)[0] : "";
  return slipDefaults.has(key) ? key : "vi";
}
