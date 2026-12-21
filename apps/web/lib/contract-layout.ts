import { TERMINATION_REASON_LABEL, CONTRACT_STATUS_LABEL, WORK_MODE_LABEL } from "./contracts";
import type { PersonnelContractRecord as Row } from "./personnel-contract-directory-api";

export const columns = [
  ["Người tạo", 82.90625],
  ["Mã HĐ", 156.875],
  ["Tên nhân sự", 400],
  ["Phòng ban", 216.734375],
  ["Chức vụ", 175.15625],
  ["Tên hợp đồng", 129.375],
  ["Tình trạng", 141.109375],
  ["Đã tạo ký số", 96.671875],
  ["Trạng thái hồ sơ ký", 131.53125],
  ["Ngày hoàn tất ký số", 136.328125],
  ["Bước duyệt", 91.765625],
  ["Trạng thái", 92.453125],
  ["Ngày ký", 104.421875],
  ["Hiệu lực từ ngày", 116.0625],
  ["Đến ngày", 102.609375],
  ["Ngày tạo", 104.9375],
  ["Hình thức hợp đồng", 135.625],
  ["Trạng thái chữ ký số", 152.25],
  ["Cấp bậc", 160],
  ["Vị trí", 190],
  ["Nơi làm việc", 210],
  ["Nhân sự", 260],
  ["ID nhân sự", 290],
  ["ID phòng ban", 290],
  ["Giờ làm việc", 140],
  ["Mã nhân sự", 150],
  ["Tên chức vụ", 180],
  ["Người ký", 190],
  ["Ngày thanh lý", 145],
  ["Lý do thanh lý", 180],
  ["Phụ lục hợp đồng", 165],
  ["Loại hợp đồng", 180],
  ["Mô tả", 260],
  ["Giấy uỷ quyền số", 170],
  ["Mã tiền tệ", 120],
  ["Tỷ giá", 120]
] as const;
export const layouts = {
  all: Array.from({ length: 17 }, (_, i) => i),
  ended: [1, 2, 3, 5, 12, 13, 14, 6, 17, 15],
  type: [0, 1, 2, 3, 6, 7, 8, 9, 10, 12, 13, 14, 15]
};
export type Tab = keyof typeof layouts;
export function columnWidth(tab: Tab, index: number): number {
  if (tab === "ended") {
    const width = [178.515625, 247, 383.28125, 195.53125, 116.34375, 128.25, 116.34375, 144.0625, 152.25, 116.421875][
      layouts.ended.indexOf(index)
    ];
    if (width) return width;
  }
  if (index >= columns.length) return index === columns.length + 2 ? 151.03125 : 125.96875;
  return columns[index][1];
}
export function contractValue(c: Row, i: number) {
  if (i >= columns.length) return c.money?.[i - columns.length]?.toLocaleString("en-US") ?? "--";
  return (
    [
      c.creatorName,
      c.code,
      c.employeeName,
      c.departmentName,
      c.jobTitleName,
      c.contractName,
      CONTRACT_STATUS_LABEL[c.status],
      c.digitalStatus,
      c.signingProfileStatus,
      c.signedCompletedAt,
      c.request?.step,
      c.request ? (c.request.approvalStatus || "Chờ duyệt") : c.approved || c.savedDirectly ? "Đã duyệt" : null,
      c.signedDate,
      c.startDate,
      c.endDate,
      c.createdAt,
      WORK_MODE_LABEL[c.workMode] ?? c.workMode,
      "Chưa kích hoạt",
      c.level,
      c.positionName,
      c.workplace,
      c.employeeName,
      c.employeeId,
      c.extra.department?.id,
      c.extra.workingHours,
      c.employeeCode,
      c.jobTitleName,
      c.extra.signer?.fullName,
      c.extra.terminatedAt,
      c.extra.terminationReason ? TERMINATION_REASON_LABEL[c.extra.terminationReason] : null,
      String(c.extra.appendixCount),
      c.extra.contractType.name,
      c.extra.note,
      c.extra.authorizationNumber,
      c.extra.currencyCode,
      c.extra.exchangeRate
    ][i] || "--"
  );
}
export function normalizeContract(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/đ/g, "d").trim();
}

export function contractMoneyColumns(options: { salary: boolean; components: { id: string; name: string }[] }) {
  if (!options.salary) return [];
  return [
    { key: "position", name: "Lương vị trí" },
    { key: "allowanceItems", name: "Phụ cấp" },
    { key: "total", name: "Tổng lương và phụ cấp" },
    { key: "allowance", name: "Lương phụ cấp" },
    { key: "insurance", name: "Lương đóng BHXH" },
    ...options.components.map((c) => ({ key: "component:" + c.id, name: c.name }))
  ];
}
