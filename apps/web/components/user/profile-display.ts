export const cardNames: Record<string, string> = {
  info: "Thông tin nhân sự",
  work: "Quá trình làm việc",
  training: "Đào tạo",
  skills: "Kỹ năng làm việc",
  receipt: "Tiến trình tiếp nhận hồ sơ",
  debt: "Công nợ",
  assets: "Tài sản",
  health: "Sức khỏe",
  attendance: "Ý thức làm việc",
  finance: "Tài chính",
  performance: "Hiệu quả công việc",
  rewards: "Khen thưởng",
  disciplines: "Kỷ luật",
  custom: "Trường tùy chỉnh",
};
export const actionNames: Record<string, string> = {
  receipt: "Cập nhật thông tin tiếp nhận",
  assign: "Kiêm nhiệm",
  work: "Cập nhật công việc",
  create: "Tạo mới đối tượng liên quan",
  related: "Liên kết đối tượng liên quan",
  welfare: "Chế độ phúc lợi",
  work_permit: "Giấy phép lao động",
  visa: "Thị Thực/Tạm trú",
  discipline: "Kỷ luật nội bộ",
  contract: "Tạo hợp đồng",
  lock: "Khóa tài khoản",
  certificate: "Chứng chỉ",
  sign: "Tạo chữ ký số",
  download: "Tải hồ sơ",
  template: "Biểu mẫu",
  document: "Thêm tài liệu",
  labels: "Nhãn",
  email: "Email",
  sms: "Sms/Zalo",
  edit: "Sửa",
  delete: "Xóa",
  clone: "Nhân bản",
  audit: "Lịch sử hoạt động",
  experience: "Kinh nghiệm làm việc",
  bank: "Tài khoản ngân hàng",
  national_id: "Căn cước",
  passport: "Hộ chiếu",
  tax: "Mã số thuế và bảo hiểm",
  benefit: "Bảo hiểm & Phúc lợi",
};
export const defaultCards = [
  ["info", "work", "training"],
  ["skills", "receipt", "debt", "assets", "health"],
  ["attendance", "finance", "performance", "rewards", "disciplines", "custom"],
];
export const defaultActions = [
  ["receipt", "assign", "work"],
  ["create", "related"],
  ["welfare", "work_permit", "visa", "discipline", "contract", "lock", "certificate", "sign"],
  ["download"],
  ["template", "document", "labels"],
  ["email", "sms"],
  ["edit", "delete", "clone"],
  ["audit"],
  ["experience", "bank", "national_id", "passport", "tax", "benefit"],
];
export type Arrangement = { groups: string[][]; hidden: string[] };
export type DisplayMode = "layout" | "actions";
export function readArrangement(mode: DisplayMode, raw?: unknown): Arrangement {
  const defaults = mode === "layout" ? defaultCards : defaultActions;
  const all = new Set(defaults.flat());
  if (!raw || typeof raw !== "object" || !("groups" in raw) || !Array.isArray(raw.groups))
    return { groups: defaults.map((c) => [...c]), hidden: [] };
  const used = new Set<string>();
  const groups = Array.from(
    { length: mode === "layout" ? 3 : Math.max(1, Math.min(15, raw.groups.length)) },
    (_, i) => {
      const row = (raw.groups as unknown[])[i];
      return !Array.isArray(row)
        ? []
        : row.filter((id): id is string => {
            if (typeof id !== "string" || !all.has(id) || used.has(id)) return false;
            used.add(id);
            return true;
          });
    },
  );
  for (const [i, c] of defaults.entries())
    for (const id of c) if (!used.has(id)) groups[Math.min(i, groups.length - 1)].push(id);
  const hidden =
    "hidden" in raw && Array.isArray(raw.hidden)
      ? raw.hidden.filter((id) => typeof id === "string" && all.has(id) && id !== "info")
      : [];
  return { groups, hidden: [...new Set<string>(hidden)] };
}
export function moveSlot(a: Arrangement, id: string, col: number, before?: string): Arrangement {
  if (!a.groups[col] || id === before || !a.groups.some((c) => c.includes(id))) return a;
  const groups = a.groups.map((c) => c.filter((x) => x !== id));
  const index = before ? groups[col].indexOf(before) : -1;
  groups[col].splice(index < 0 ? groups[col].length : index, 0, id);
  return { ...a, groups };
}
