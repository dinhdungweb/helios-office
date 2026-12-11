"use client";
import {useRef, useState, type ReactNode, type ComponentType} from "react";
import {CaretRight} from "@/lib/icons";
import css from "./attendance-template.module.css";

export function TemplateActionSubmenu({label, Icon, children}: {label: string; Icon: ComponentType<{size?: number}>; children: ReactNode}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [position, setPosition] = useState({left: 0, top: 0});
  return <details ref={ref} className={css.detailMenu}
    onMouseEnter={event => {
      const current=event.currentTarget;
      current.closest('[role="menu"]')?.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(other=>{if(other!==current)other.open=false;});
      current.open = true;
    }}
    onMouseLeave={event => {if (!event.currentTarget.contains(document.activeElement)) event.currentTarget.open = false;}}
    onToggle={event => {
      if (!event.currentTarget.open) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const height=event.currentTarget.querySelector<HTMLElement>('[role="menu"]')?.offsetHeight??150;
      setPosition({left: rect.right + 244 <= window.innerWidth ? rect.right + 4 : Math.max(8, rect.left - 244), top: Math.max(8, Math.min(rect.top - 6, window.innerHeight - height - 8))});
    }}><summary role="menuitem" aria-haspopup="menu"><Icon size={16}/>{label}<CaretRight size={14}/></summary><div role="menu" aria-label={label} style={position}>{children}</div></details>;
}
