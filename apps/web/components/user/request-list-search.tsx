"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, IconButton } from "@/components/ui/primitives";
import { MagnifyingGlass, SlidersHorizontal, X } from "@/lib/icons";
import { REQUEST_STATUS_LABEL } from "@/lib/request-format";
import { requestUrl, type RequestParams } from "@/lib/request-workspace";
import styles from "@/components/payroll/payroll-list.module.css";

const statuses = [
  { value: "", label: "Mọi trạng thái" },
  ...Object.entries(REQUEST_STATUS_LABEL).map(([value, label]) => ({ value, label }))
];

export function RequestListSearch({ params }: { params: RequestParams }) {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(params.q ?? "");
  const [created, setCreated] = useState(params.created ?? "");
  const [status, setStatus] = useState(params.status ?? "");

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener("pointerdown", dismiss);
    return () => window.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function submit(event: FormEvent<HTMLFormElement>, advanced: boolean) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const overrides = advanced ? {
      department: String(form.get("department") ?? "").trim() || undefined,
      position: String(form.get("position") ?? "").trim() || undefined,
      created: created || undefined,
      ...(params.group ? {} : { status: status || undefined })
    } : {};
    setOpen(false);
    router.push(requestUrl(params, { ...overrides, q: query.trim() || undefined, request: undefined, tab: undefined, page: undefined }));
  }

  return <div className={styles.cycleSearch} ref={root} onKeyDown={(event) => {
    if (event.key === "Escape" && !event.defaultPrevented && open) {
      setOpen(false);
      trigger.current?.focus();
    }
  }}>
    <form className="user-top-search" role="search" aria-label="Tìm kiếm đơn từ" onSubmit={(event) => submit(event, false)}>
      <MagnifyingGlass size={17} aria-hidden="true" />
      <input type="search" aria-label="Tìm kiếm đơn từ" placeholder="Tìm kiếm" value={query} maxLength={200} onChange={(event) => setQuery(event.target.value)} />
      <button className="icon-button" type="button" ref={trigger} aria-label="Bộ lọc tìm kiếm" aria-expanded={open}
        aria-controls={open ? "request-search-options" : undefined} onClick={() => setOpen((value) => !value)}><SlidersHorizontal size={16} /></button>
    </form>
    {open && <form className={styles.searchPanel} id="request-search-options" onSubmit={(event) => submit(event, true)} aria-label="Tìm kiếm nâng cao">
      <header><strong>Tìm kiếm</strong><IconButton label="Đóng tìm kiếm" onClick={() => { setOpen(false); trigger.current?.focus(); }}><X size={16} /></IconButton></header>
      <div className={styles.searchFields}>
        <FormInput aria-label="Từ khóa" placeholder="Từ khóa" value={query} maxLength={200} onChange={(event) => setQuery(event.target.value)} />
        <FormField label="Ngày tạo"><FormDatePicker floating ariaLabel="Ngày tạo" placeholder="dd/mm/yyyy" defaultValue={created} onValueChange={setCreated} /></FormField>
        <FormField label="Phòng ban"><FormInput name="department" placeholder="Tìm phòng ban" maxLength={160} defaultValue={params.department} /></FormField>
        <FormField label="Vị trí"><FormInput name="position" placeholder="Tìm vị trí" maxLength={160} defaultValue={params.position} /></FormField>
        {!params.group && <FormField label="Trạng thái"><FormSelect floating ariaLabel="Trạng thái" menuLabel="Trạng thái"
          placeholder="Mọi trạng thái" options={statuses} defaultValue={status} onValueChange={setStatus} /></FormField>}
      </div>
      <footer>
        <Button onClick={() => {
          setOpen(false);
          setQuery("");
          setCreated("");
          setStatus("");
          router.push(requestUrl(params, { q: undefined, created: undefined, department: undefined, position: undefined, status: undefined,
            group: undefined, request: undefined, tab: undefined, page: undefined }));
        }}>Xóa bộ lọc</Button>
        <Button variant="primary" type="submit">Tìm kiếm</Button>
      </footer>
    </form>}
  </div>;
}
