"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AppLauncher } from "@/components/dashboard/app-launcher";
import { FormSwitch } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import type { LauncherDestinations } from "@/lib/app-launcher";
import {
  CalendarBlank, CalendarCheck, ChartLineSquare, ChatCircle, ClipboardText, Clock, CurrencyDollar, EnvelopeSimple, FileText,
  IdentificationBadge, LinkSimple, ListBullets, MagicWand, PayrollSheet, Phone, PieChart, ProductBox, UserCircle, Users, WarningCircle
} from "@/lib/icons";
import type { ModuleSidebarConfig, ModuleSidebarPreference, SidebarIcon, SidebarItem } from "@/lib/module-sidebar";
import styles from "./module-sidebar.module.css";

const icons = {
  dashboard: ChartLineSquare, requests: ClipboardText, warning: WarningCircle, attendance: Clock,
  calendar: CalendarBlank, device: Phone, leave: CalendarCheck, reports: ListBullets, people: Users,
  contracts: FileText, decisions: IdentificationBadge, payroll: CurrencyDollar, templates: PayrollSheet, products: ProductBox,
  chart: PieChart, mail: EnvelopeSimple, sms: ChatCircle, link: LinkSimple
};

function ItemIcon({ icon, size = 18 }: { icon: SidebarIcon; size?: number }) {
  if (icon === "tax") return <span className={styles.taxIcon} aria-hidden="true">%</span>;
  const Icon = icons[icon];
  return <Icon aria-hidden="true" size={size} weight="duotone" />;
}

function SidebarLink({ item, mobile = false, selected }: { item: SidebarItem; mobile?: boolean; selected: boolean }) {
  const className = `${mobile ? "user-mobile-nav-link" : "user-rail-link"}${selected ? " is-current" : ""}`;
  const content = <><ItemIcon icon={item.icon} /><span>{item.label}</span></>;
  if (item.children?.length) return <SidebarSubmenu item={item} selected={selected} mobile={mobile} className={className} content={content} />;
  return item.href ? (
    <Link href={item.href} className={className} aria-current={selected ? "page" : undefined} title={item.label}>{content}</Link>
  ) : (
    <span className={className} aria-disabled="true" title={`${item.label} chưa triển khai`}>{content}</span>
  );
}

function SidebarSubmenu({ item, selected, mobile, className, content }: { item: SidebarItem; selected: boolean; mobile: boolean; className: string; content: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const trigger = useRef<HTMLButtonElement>(null);
  const entry = useRef<HTMLAnchorElement>(null);
  // These open their own page when clicked; the list shows on hover.
  const linked = (item.key === "leave" || item.key === "email") && !mobile;
  return <div className={styles.submenuGroup}
    onPointerEnter={event => { if (!mobile && event.pointerType === "mouse") setOpen(true); }}
    onPointerLeave={event => { if (!mobile && event.pointerType === "mouse" && (!event.currentTarget.contains(document.activeElement) || (linked && !document.activeElement?.matches(":focus-visible")))) setOpen(false); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setOpen(false); (entry.current ?? trigger.current)?.focus(); } }}>
    {linked && item.href ? (
      <Link href={item.href} ref={entry} className={className} aria-expanded={open}
        aria-current={selected ? "true" : undefined}
        onClick={event => {
          if (event.detail && !open && window.matchMedia("(hover: none)").matches) {
            event.preventDefault();
            setOpen(true);
          } else setOpen(false);
        }}
        onKeyDown={event => {
          if (event.key === "ArrowRight" || event.key === "ArrowDown" || event.key === " ") {
            event.preventDefault();
            setOpen(true);
            requestAnimationFrame(() => entry.current?.nextElementSibling?.querySelector("a")?.focus());
          }
        }}>{content}</Link>
    ) : <button ref={trigger} type="button" className={`${className} ${mobile ? "user-mobile-nav-button" : "user-rail-link-button"}`} aria-expanded={open} aria-current={selected ? "true" : undefined}
      onClick={event => setOpen(value => !mobile && event.detail > 0 ? true : !value)}>{content}</button>}
    {open ? <div className={`${styles.submenu} ${mobile ? styles.mobileSubmenu : ""}`} aria-label={`Các mục ${item.label}`}>
      {item.children?.map(child => <Link key={child.href} href={child.href} aria-current={(item.key==="alerts" && window.location.pathname+window.location.search.split("&")[0]===child.href) || pathname === child.href || ((item.key === "leave" || (item.key === "email" && selected)) && pathname.startsWith(child.href + "/")) ? "page" : undefined}
        onClick={() => setOpen(false)}>{child.label}</Link>)}
    </div> : null}
  </div>;
}

export function ModuleSidebarMenu({ active, className, config, launcher, mobile = true, saved }: {
  active: string;
  className?: string;
  config: ModuleSidebarConfig;
  launcher: LauncherDestinations;
  mobile?: boolean;
  saved: ModuleSidebarPreference;
}) {
  const [committed, setCommitted] = useState<ModuleSidebarPreference>();
  const [draft, setDraft] = useState<ModuleSidebarPreference>(saved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const mobileNav = useRef<HTMLElement>(null);
  const preference = committed ?? saved;
  const byKey = new Map(config.items.map((item) => [item.key, item]));
  const orderItems = ({ order }: ModuleSidebarPreference) => [...new Set([...order, ...byKey.keys()])]
    .flatMap((key) => byKey.get(key) ?? []);
  const visible = orderItems(preference).filter((item) => !preference.hidden.includes(item.key));
  const editable = orderItems(draft);

  // On phones the menu scrolls sideways; the page you are on must not start out of sight.
  useEffect(() => {
    const nav = mobileNav.current;
    const current = nav?.querySelector<HTMLElement>(".is-current");
    if (!nav || !current) return;
    const box = nav.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.right > box.right || item.left < box.left) nav.scrollLeft += item.left - box.left - (box.width - item.width) / 2;
  }, [active]);

  function openCustomizer() {
    setDraft(preference);
    setError("");
    dialog.current?.showModal();
  }

  function closeCustomizer() {
    if (!saving) dialog.current?.close();
  }

  function moveItem(item: string, target: string) {
    const order = editable.map((entry) => entry.key);
    const from = order.indexOf(item);
    const to = order.indexOf(target);
    if (from < 0 || to < 0 || from === to) return;
    order.splice(from, 1);
    order.splice(to, 0, item);
    setDraft({ ...draft, order: [...order, ...draft.order.filter((key) => !byKey.has(key))] });
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/user-preferences/${encodeURIComponent(config.scope)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: draft })
      });
      if (!response.ok) throw new Error("Could not save sidebar preferences");
      setCommitted(draft);
      dialog.current?.close();
    } catch {
      setError("Chưa lưu được tùy chỉnh. Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  }

  const customizeLabel = `Tùy chỉnh menu ${config.name}`;
  return (
    <>
      <aside className={`user-rail ${styles.rail}${className ? ` ${className}` : ""}`} aria-label={`Điều hướng ${config.name}`}>
        <div className="user-rail-launcher"><AppLauncher destinations={launcher} /></div>
        <nav className="user-rail-nav" aria-label={`Phân hệ ${config.name}`}>
          {visible.map((item) => <SidebarLink key={item.key} item={item} selected={item.key === active} />)}
          <div className={styles.customize}>
            <button className="user-rail-link user-rail-link-button" type="button" aria-label={customizeLabel} onClick={openCustomizer}>
              <MagicWand size={18} aria-hidden="true" /><span>Tùy chỉnh</span>
            </button>
          </div>
        </nav>
        <span className="user-ai-link" aria-disabled="true" title="AI Support chưa triển khai"><UserCircle size={18} aria-hidden="true" /><span>AI Support</span></span>
      </aside>

      {mobile && <nav ref={mobileNav} className={`user-mobile-nav ${styles.mobileRail}`} aria-label={`Điều hướng ${config.name} trên thiết bị di động`}>
        {visible.filter((item) => item.href).map((item) => <SidebarLink key={item.key} item={item} mobile selected={item.key === active} />)}
        <button className="user-mobile-nav-link user-mobile-nav-button" type="button" aria-label={customizeLabel} onClick={openCustomizer}>
          <MagicWand size={18} aria-hidden="true" /><span>Tùy chỉnh</span>
        </button>
      </nav>}

      <ModalDialog className={styles.dialog} ref={dialog} title={customizeLabel} onCloseRequest={closeCustomizer}
        onCancel={(event) => { event.preventDefault(); closeCustomizer(); }}>
        <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <ul className={styles.preferenceList}>
            {editable.map((item, index) => (
              <li className={styles.preferenceRow} key={item.key} data-sidebar-item={item.key}>
                <button type="button" className={styles.grip} disabled={saving}
                  aria-label={`Đổi thứ tự ${item.label}`} title="Kéo để đổi thứ tự hoặc dùng phím mũi tên lên, xuống"
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    event.preventDefault();
                    event.currentTarget.focus();
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onPointerUp={(event) => {
                    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-sidebar-item]");
                    const target = row?.dataset.sidebarItem;
                    if (target) moveItem(item.key, target);
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                    event.preventDefault();
                    const adjacent = editable[index + (event.key === "ArrowUp" ? -1 : 1)];
                    if (adjacent) moveItem(item.key, adjacent.key);
                  }}>
                  <span aria-hidden="true" />
                </button>
                <ItemIcon icon={item.icon} size={16} />
                <span>{item.label}</span>
                <FormSwitch label={<span className="sr-only">Hiện {item.label}</span>} role="switch"
                  checked={!draft.hidden.includes(item.key)} disabled={saving}
                  onChange={(event) => setDraft({ ...draft, hidden: event.target.checked
                    ? draft.hidden.filter((key) => key !== item.key)
                    : [...draft.hidden, item.key] })} />
              </li>
            ))}
          </ul>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <footer className={styles.footer}>
            <button className={styles.reset} type="button" disabled={saving} onClick={() => setDraft({ order: [], hidden: [] })}>MẶC ĐỊNH</button>
            <button className="primary-button" type="submit" disabled={saving}>{saving ? "ĐANG LƯU…" : "CẬP NHẬT"}</button>
          </footer>
        </form>
      </ModalDialog>
    </>
  );
}
