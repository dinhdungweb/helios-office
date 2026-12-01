"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { IconButton, ModalDialog } from "@/components/ui/primitives";
import { CaretDown, FunnelSimple, GearSix } from "@/lib/icons";
import { personnelBoardPath, reportPeriods, type ReportPeriod, type ReportTab } from "@/lib/personnel-board-config";

export function PersonnelReportControls({ tab, period, departments, selectedDepartments, designHref }: {
  tab: ReportTab;
  period: (typeof reportPeriods)[number];
  departments: { id: string; name: string }[];
  selectedDepartments: string[];
  designHref: Route;
}) {
  const router = useRouter();
  const filter = useRef<HTMLDialogElement>(null);
  const departmentListId = useId();
  const [draftPeriod, setDraftPeriod] = useState<ReportPeriod>(period.key);
  const [draftDepartments, setDraftDepartments] = useState(selectedDepartments);
  const [showDepartments, setShowDepartments] = useState(false);
  const [departmentQuery, setDepartmentQuery] = useState("");

  function applyFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new URLSearchParams();
    if (tab !== "report") query.set("tab", tab);
    if (draftPeriod !== "current") query.set("period", draftPeriod);
    draftDepartments.forEach((id) => query.append("department", id));
    filter.current?.close();
    router.push(`${personnelBoardPath}${query.size ? `?${query}` : ""}` as Route, { scroll: false });
  }

  return (
    <div className="personnel-dashboard-tools">
      <span className="personnel-report-period">{period.description}</span>
      <IconButton label="Bộ lọc cho dashboard" isActive={period.key !== "current" || selectedDepartments.length > 0}
        aria-haspopup="dialog" onClick={() => {
          setDraftPeriod(period.key);
          setDraftDepartments(selectedDepartments);
          setShowDepartments(false);
          setDepartmentQuery("");
          filter.current?.showModal();
        }}><FunnelSimple size={17} aria-hidden="true" /></IconButton>
      <Link href={designHref} className="icon-button" aria-label="Thiết kế báo cáo" title="Thiết kế báo cáo"><GearSix size={17} aria-hidden="true" /></Link>

      <ModalDialog ref={filter} className="personnel-filter-modal" title="Bộ lọc cho dashboard" onCloseRequest={() => filter.current?.close()}>
        <form onSubmit={applyFilter} className="personnel-report-dialog">
          <div className="account-dialog-field personnel-report-department-field" onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setShowDepartments(false);
          }}>
            <span>Phòng ban</span>
            <button type="button" className="form-input personnel-department-trigger" aria-label="Chọn phòng ban"
              aria-controls={departmentListId} aria-expanded={showDepartments} disabled={!departments.length}
              onClick={() => setShowDepartments(!showDepartments)}>
              {draftDepartments.length ? `Đã chọn ${draftDepartments.length} phòng ban` : "Chọn nhiều"} <CaretDown size={16} />
            </button>
            {showDepartments && (
              <div className="personnel-department-options" id={departmentListId}>
                <input type="search" className="form-input" aria-label="Tìm phòng ban" placeholder="Tìm phòng ban"
                  value={departmentQuery} onChange={(event) => setDepartmentQuery(event.currentTarget.value)} />
                <div className="personnel-report-checklist">
                  {departments.filter(({ name }) => name.toLocaleLowerCase("vi").includes(departmentQuery.trim().toLocaleLowerCase("vi"))).map(({ id, name }) => (
                    <label key={id}>
                      <input type="checkbox" checked={draftDepartments.includes(id)} onChange={(event) => {
                        setDraftDepartments(event.currentTarget.checked ? [...draftDepartments, id] : draftDepartments.filter((item) => item !== id));
                      }} /> {name}
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
          <label className="account-dialog-field">
            <span>Ngày tạo</span>
            <select className="form-select" value={draftPeriod} onChange={(event) => setDraftPeriod(event.currentTarget.value as ReportPeriod)}>
              {reportPeriods.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <div className="account-dialog-actions">
            <button className="secondary-button" type="button" onClick={() => filter.current?.close()}>HỦY BỎ</button>
            <button className="primary-button" type="submit">CẬP NHẬT</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
