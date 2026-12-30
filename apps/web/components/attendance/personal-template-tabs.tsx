import type { Route } from "next";
import Link from "next/link";
import type { PersonalTemplateChoice } from "@/lib/personal-attendance-templates";

type Props = { items: PersonalTemplateChoice[]; selected?: string; month: string; shared?: boolean };

export function PersonalTemplateTabs({ items, selected, month, shared }: Props) {
  const base = "/user/attendance?month=" + month;
  const links = [
    { href: base, label: items.some(item => item.name.trim().toLocaleLowerCase("vi") === "bảng công toàn bộ công ty") ? "Theo lịch ca" : "Bảng công toàn bộ công ty", active: !selected && !shared },
    ...items.map(item => ({ href: base + "&template=" + item.id, label: item.name, active: selected === item.id && !shared })),
    { href: base + "&view-list=1", label: "Danh sách", active: shared }
  ];
  return <nav className="attendance-board-tabs" aria-label="Bảng công cá nhân">
    {links.map(({ href, label, active }) => <Link key={href} className={active ? "is-active" : undefined}
      aria-current={active ? "page" : undefined} href={href as Route}>{label}</Link>)}
  </nav>;
}
