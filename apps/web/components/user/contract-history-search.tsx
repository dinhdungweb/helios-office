"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import { MagnifyingGlass, SlidersHorizontal, X, CaretDown } from "@/lib/icons";
import css from "./contract-history-search.module.css";

const contracts = "/apps/personnel-contract-contract/export-histories";
const states = [
  { value: "PENDING", label: "Đang chờ" }, { value: "DONE", label: "Hoàn thành" }, { value: "ERROR", label: "Lỗi" }
];

export function ContractHistorySearch({ query, authors, path = contracts }: { query: string; authors: { value: string; label: string }[]; path?: string }) {
  const filters = new URLSearchParams(query);
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, search] = useState(filters.get("s") ?? "");
  const [status, setStatus] = useState(filters.get("status")?.split(",") ?? []);
  const [expanded, toggle] = useState(false);
  const [author, setAuthor] = useState(filters.get("author") ?? "");
  const [from, setFrom] = useState(filters.get("date_from") ?? "");
  const [to, setTo] = useState(filters.get("date_to") ?? "");
  const close = () => { toggle(false); dialog.current?.close(); };
  function show(button: HTMLButtonElement) {
    const bounds = button.getBoundingClientRect();
    const el = dialog.current!;
    el.style.left = Math.min(Math.max(8, window.innerWidth - 590), Math.max(8, bounds.right - 582)) + "px";
    el.style.top = bounds.bottom + 5 + "px";
    el.showModal();
  }
  return <>
    <form action={path} className={"user-top-search " + css.search} role="search">
      <MagnifyingGlass size={17}/>
      <input type="search" aria-label="Tìm kiếm" placeholder="Tìm kiếm" name="s" value={text} maxLength={200} onChange={e => search(e.target.value)} />
      {Array.from(filters).filter(([key]) => key !== "s" && key !== "status").map(([key, value]) =>
        <input key={key} type="hidden" name={key} value={value}/>)}
      {filters.get("status")?.split(",").map(s => <input type="hidden" key={s} name="status[]" value={s}/>)}
      {query && <Link href={path as Route} aria-label="Bỏ tìm kiếm"><X size={15}/></Link>}
      <button className="icon-button" aria-label="Bộ lọc tìm kiếm" type="button" onClick={e => show(e.currentTarget)}>
        <SlidersHorizontal size={17}/>
      </button>
    </form>
    <ModalDialog className={css.filters} title="Tìm kiếm" ref={dialog} onCloseRequest={close}
      onCancel={close} onPointerDown={e => {
        if (e.target === dialog.current) close();
        if (!(e.target as Element).closest('[data-status-picker]')) toggle(false);
      }}>
      <form action={path}>
        {text && <input type="hidden" name="s" value={text}/>}
        <div className={css.fields}>
          <div className={css.state} data-status-picker="" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) toggle(false); }}>
            <button type="button" aria-label="Trạng thái" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
              {states.filter(s => status.includes(s.value)).map(s => s.label).join(", ") || "Trạng thái"}<CaretDown size={15}/>
            </button>
            {status.map(s => <input type="hidden" key={s} name="status[]" value={s}/>)}
            {expanded && <div role="group" aria-label="Trạng thái export">
              {states.map(({ value, label }) => <button key={value} type="button" aria-pressed={status.includes(value)}
                onClick={() => setStatus(list => list.includes(value) ? list.filter(v => v !== value) : [...list, value])}>{label}</button>)}
            </div>}
          </div>
          <FormSelect ariaLabel="Người thực hiện" menuLabel="Người thực hiện" placeholder="Người thực hiện" name="author" value={author}
            onValueChange={setAuthor} options={[{ label: "Tất cả", triggerLabel: "Người thực hiện", value: "" }, ...authors]}/>
          <div className={css.days}>
            <FormDatePicker placeholder="Từ ngày" name="date_from" value={from} onValueChange={setFrom} max={to || undefined} floating/>
            <FormDatePicker placeholder="Đến ngày" name="date_to" value={to} onValueChange={setTo} min={from || undefined} floating/>
          </div>
        </div>
        <footer><button type="submit">TÌM KIẾM</button></footer>
      </form>
    </ModalDialog>
  </>;
}
