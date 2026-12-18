"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { companyViewLabel } from "@/lib/attendance-template-menu";
import { loadBoardOptions } from "@/lib/board-template-options";
import { useAttendanceToolsMenu } from "./attendance-tools-menu";
import css from "./board-template-menu.module.css";

type Option = { id: string; name: string };
export function BoardTemplateMenu({
  options, pageCount, selected, onSelect, className, summaryClassName, icon,
}: {
  options: Option[];
  pageCount: number | null;
  selected: string;
  onSelect: (id: string) => void;
  className: string;
  summaryClassName?: string;
  icon: ReactNode;
}) {
  const { ref } = useAttendanceToolsMenu();
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [extra, setExtra] = useState<Option[]>([]);
  const [failure, setFailure] = useState(false);
  const [ready, setReady] = useState(pageCount !== null && pageCount <= 1);
  const choices = Array.from(new Map([...options, ...extra].map(item => [item.id, item])).values());

  useEffect(() => {
    if (ref.current?.open) setOpen(true);
  }, [ref]);

  useEffect(() => {
    if (!open || ready || failure) return;
    let cancelled = false;
    async function read() {
      const more: Option[] = [];
      for (let page = pageCount === null ? 1 : 2, last = pageCount ?? 1; page <= last; page++) {
        const data = await loadBoardOptions(page);
        if (cancelled) return;
        more.push(...data.items);
        if (page === 1) last = data.pageCount;
      }
      setExtra(more);
      setReady(true);
    }
    void read().catch(() => { if (!cancelled) setFailure(true); });
    return () => { cancelled = true; };
  }, [open, pageCount, ready, failure]);

  useEffect(() => {
    const root = ref.current;
    const menu = panel.current;
    if (!open || !root || !menu) return;
    // Keep a short list under the trigger. Long lists can use the full viewport.
    const position = () => {
      const anchor = root.getBoundingClientRect();
      menu.style.top = Math.max(0, Math.min(anchor.bottom, innerHeight - menu.offsetHeight)) + "px";
      menu.style.left = Math.max(8, Math.min(anchor.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8)) + "px";
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(menu);
    window.addEventListener("resize", position);
    return () => { observer.disconnect(); window.removeEventListener("resize", position); };
  }, [open, ref]);

  function select(id: string) {
    if (ref.current) ref.current.open = false;
    onSelect(id);
  }
  return (
    <details className={className} ref={ref} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className={summaryClassName} title={choices.find(item => item.id === selected)?.name}>{icon} Xem theo</summary>
      <div className={css.options} ref={panel}>
        <button type="button" aria-current={!selected ? "true" : undefined} onClick={() => select("")}>{companyViewLabel(choices)}</button>
        {choices.map(item => <button key={item.id} type="button" aria-current={selected === item.id ? "true" : undefined}
          onClick={() => select(item.id)}>{item.name}</button>)}
        {!ready && (failure
          ? <button type="button" onClick={() => setFailure(false)}>Tải lại danh sách bảng công</button>
          : <span role="status">Đang tải…</span>)}
      </div>
    </details>
  );
}
