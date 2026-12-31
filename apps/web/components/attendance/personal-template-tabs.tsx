import type { Route } from "next";
import Link from "next/link";
import type { PersonalTemplateChoice } from "@/lib/personal-attendance-templates";

type Props = { items: PersonalTemplateChoice[]; selected?: string; month: string; shared?: boolean };

export function PersonalTemplateTabs({ items, selected, month, shared }: Props) {
  const base = "/user/attendance?month=" + month;
  // Like 1Office, only the boards the employee belongs to. HOFF's own board stands in when none applies.
  const links = [
    ...(!items.length || (!selected && !shared) ? [{ href: base, label: "Theo lịch ca", active: !shared }] : []),
    ...items.map(item => ({ href: base + "&template=" + item.id, label: item.name, active: selected === item.id && !shared })),
    { href: base + "&view-list=1", label: "Danh sách", active: shared }
  ];
  return <nav className="attendance-board-tabs" aria-label="Bảng công cá nhân">
    {links.map(({ href, label, active }) => <Link key={href} className={active ? "is-active" : undefined}
      aria-current={active ? "page" : undefined} href={href as Route}>{label}</Link>)}
  </nav>;
}
