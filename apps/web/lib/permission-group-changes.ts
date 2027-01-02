import type { SettingDifference } from "@/lib/personnel-category-types";

export type GroupFields = { name: string; licensePlan: string; isDefault: boolean; systemAdmin: boolean; permissions: string };

const yes = (value: boolean) => (value ? "Có" : "Không");

/** "Chi tiết thay đổi" of one edit, in the order of the form. */
export function groupChanges(before: GroupFields, after: GroupFields): SettingDifference[] {
  const row = (label: string, from: string, to: string) => ({ label, before: from || "--", after: to || "--", changed: from !== to });
  return [
    row("Tên nhóm", before.name, after.name),
    row("Nhóm người dùng", before.licensePlan.toUpperCase(), after.licensePlan.toUpperCase()),
    row("Quản trị hệ thống", yes(before.systemAdmin), yes(after.systemAdmin)),
    row("Nhóm mặc định", yes(before.isDefault), yes(after.isDefault)),
    row("Chi tiết quyền", before.permissions, after.permissions)
  ];
}

/** "NHÂN SỰ" and its rows become "Nhân sự:" and "- Hợp đồng: Xem phòng ban", one per line. */
export function permissionText(sections: { category: string; items: { label: string; cells: string[] }[] }[]) {
  return sections.filter(({ items }) => items.length).map(({ category, items }) => {
    const title = category.charAt(0) + category.slice(1).toLocaleLowerCase("vi");
    return [`${title}:`, ...items.map(({ label, cells }) => `- ${label}${cells.length ? `: ${cells.join(", ")}` : ""}`)].join("\n");
  }).join("\n");
}
