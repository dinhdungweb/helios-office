"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Eye } from "@/lib/icons";
import { useAttendanceToolsMenu } from "./attendance-tools-menu";
import styles from "./attendance-subreport.module.css";

type Props = {
  template: string;
  month: string;
  q: string;
  detail: boolean;
  options: { id: string; name: string }[];
  templateSearch: string;
};

function searchable(text: string) {
  return text.trim().toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
}

export function TemplateReportSwitch({template,month,q,detail,options,templateSearch}: Props) {
  const {ref,onAction} = useAttendanceToolsMenu();
  const [query, setQuery] = useState(templateSearch);
  const preserved = {month,q,...(detail ? {tab:"detail"} : {})};
  const filter = searchable(query);
  const matches = options.filter(option => searchable(option.name).includes(filter));
  const eligible = options.some(option => option.id === template);
  const lastSelection = useRef<string | null>(null);

  // Only a successfully displayed, active report counts. Server prefetches,
  // configuration previews, exports and monthly administration don't mount this menu.
  useEffect(() => {
    if (!eligible || lastSelection.current === template) return;
    lastSelection.current = template;
    const retryLater = () => {
      if (lastSelection.current === template) lastSelection.current = null;
    };
    void fetch("/api/user-preferences/attendance.timesheet.last-template", {
      method: "PATCH", keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: { templateId: template } })
    }).then(response => { if (!response.ok) retryLater(); }).catch(retryLater);
  }, [eligible, template]);

  return <details className={styles.templateMenu} ref={ref}
    onToggle={event => { if (!event.currentTarget.open) setQuery(""); }}
    onClick={event => { if ((event.target as Element).closest("a")) onAction(event); }}>
    <summary><Eye size={16} aria-hidden="true"/>Xem theo</summary>
    <div className={styles.templateOptions}>
      <form role="search" onSubmit={event => event.preventDefault()}>
        <input type="search" aria-label="Tìm mẫu bảng công" placeholder="Tìm mẫu bảng công"
          value={query} onChange={event => setQuery(event.target.value)} />
      </form>
      {matches.map(option => <Link key={option.id} aria-current={option.id === template ? "page" : undefined}
        href={`/user/attendance/timesheet/boards?${new URLSearchParams({...preserved,template:option.id})}`}>{option.name}</Link>)}
      {!matches.length && <p role="status">Không tìm thấy bảng chấm công.</p>}
      <hr/>
      <Link href="/user/attendance/timesheet/boards">Danh sách mẫu bảng công</Link>
      <Link href={`/user/attendance/timesheet?view=period&month=${month}`}>Quản lý kỳ công tháng</Link>
    </div>
  </details>;
}
