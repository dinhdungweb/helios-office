"use client";
import { CollapseButton } from "./collapse-button";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ModalDialog } from "@/components/ui/primitives";
import { CaretDown, Plus } from "@/lib/icons";
import { formatDay } from "@/lib/employee-records";
import { addSalaryProfileAction } from "@/lib/salary-profile-actions";
import { SALARY_SOURCE_LABEL, formatMoney, type SalaryComponent, type SalaryHistory, type SalaryProfile } from "@/lib/salary-profiles";
import { SalaryGroupEditor, emptySalaryGroup, salaryGroupsPayload, type SalaryGroupDraft } from "./salary-group-editor";

// Phase 4 task 4 (PY-07): the right-hand panel of "Công việc & hợp đồng", like 1Office: "Quá trình làm
// việc" and "Lịch sử lương" tabs. The salary tab shows each salary from its date, newest first,
// opened to list its items; HR with permission.salary.manage adds a new salary from a date.

function SalaryEntry({ profile, isCurrent, defaultOpen }: { profile: SalaryProfile; isCurrent: boolean; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = `salary-entry-${profile.id}`;
  return (
    <li className={["salary-history-entry", isCurrent ? "is-current" : "", profile.replaced ? "is-replaced" : ""].filter(Boolean).join(" ")}>
      <span className="salary-history-dot" aria-hidden="true" />
      <div className="salary-history-when">
        <time dateTime={profile.effectiveFrom}>{formatDay(profile.effectiveFrom)}</time>
        {isCurrent ? <span className="salary-history-badge">Đang áp dụng</span> : null}
        {profile.replaced ? <span className="salary-history-badge is-muted">Đã được thay trong cùng ngày</span> : null}
        {!profile.replaced && profile.effectiveTo ? <small>đến {formatDay(profile.effectiveTo)}</small> : null}
      </div>
      <div className="salary-history-card">
        <button className="salary-history-toggle" type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((value) => !value)}>
          <span>{SALARY_SOURCE_LABEL[profile.sourceType]}</span>
          <strong>{formatMoney(profile.total)}</strong>
          <CaretDown size={14} weight="duotone" aria-hidden="true" />
        </button>
        <dl className="salary-history-lines" id={bodyId} hidden={!open}>
          {profile.lines.map((line) => (
            <div key={line.id}>
              <dt>{line.name}</dt>
              <dd>{formatMoney(line.amount)}</dd>
            </div>
          ))}
          {profile.insuranceSalary !== null ? (
            <div className="is-insurance">
              <dt>Lương đóng BHXH</dt>
              <dd>{formatMoney(profile.insuranceSalary)}</dd>
            </div>
          ) : null}
          {profile.note ? <p className="salary-history-note">{profile.note}</p> : null}
        </dl>
      </div>
    </li>
  );
}

function AddSalaryDialog({ employeeId, components, today, onClose }: { employeeId: string; components: SalaryComponent[]; today: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const router = useRouter();
  const [groups, setGroups] = useState<SalaryGroupDraft[]>([emptySalaryGroup(1, 2, today)]);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const save = () => {
    const payload = salaryGroupsPayload(groups);
    if (!payload.ok) return setError(payload.error);
    if (!payload.groups.length) return setError("Thêm ít nhất một khoản lương hoặc phụ cấp.");
    setError(null);
    startSaving(async () => {
      const result = await addSalaryProfileAction(employeeId, payload.groups[0]);
      if (!result.ok) return setError(result.error);
      router.refresh();
      onClose();
    });
  };

  return (
    <ModalDialog className="salary-dialog" ref={dialogRef} title="Thêm mức lương" onCloseRequest={onClose}>
      <div className="account-dialog-form salary-dialog-form">
        <p className="salary-dialog-hint">Mức lương mới áp dụng từ ngày đã chọn; mức đang áp dụng tự kết thúc ngày hôm trước. Lịch sử cũ được giữ nguyên.</p>
        <SalaryGroupEditor allowMultiple={false} components={components} groups={groups} onChange={setGroups} />
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose}>HỦY BỎ</button>
          <button className="primary-button" disabled={isSaving} type="button" onClick={save}>{isSaving ? "ĐANG LƯU..." : "CẬP NHẬT"}</button>
        </div>
      </div>
    </ModalDialog>
  );
}

export function WorkSalaryTabsPanel({
  components,
  employeeId,
  salary,
  salaryError,
  workActions,
  workTimeline
}: {
  components: SalaryComponent[];
  employeeId: string;
  salary: SalaryHistory | null;
  // Set when the history could not be loaded (not when the viewer may not see it: then salary is null and no tab shows).
  salaryError?: string;
  workActions: ReactNode;
  workTimeline: ReactNode;
}) {
  const [tab, setTab] = useState<"work" | "salary">("work");
  const panelRef = useRef<HTMLElement | null>(null);
  // AT-54: the header menu's "Lương chính" opens this tab.
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get("salary") !== "1" || (!salary && !salaryError)) return;
    const frame = requestAnimationFrame(() => {
      setTab("salary");
      panelRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      url.searchParams.delete("salary");
      history.replaceState(null, "", url);
    });
    return () => cancelAnimationFrame(frame);
  }, [salary, salaryError]);
  const [adding, setAdding] = useState(false);
  const showSalary = Boolean(salary || salaryError);
  const visible = salary?.history.filter((profile) => !profile.replaced) ?? [];
  const replaced = salary?.history.filter((profile) => profile.replaced) ?? [];

  return (
    <section className="employee-profile-panel" aria-labelledby="profile-work-timeline-title" ref={panelRef}>
      <header className="employee-profile-panel-header profile-work-history-header">
        <div className="profile-work-history-tabs" role="tablist" aria-label="Lịch sử công việc và lương">
          <button className={tab === "work" ? "is-active" : ""} id="profile-work-timeline-title" type="button" role="tab" aria-selected={tab === "work"} onClick={() => setTab("work")}>
            Quá trình làm việc
          </button>
          {showSalary ? (
            <button className={tab === "salary" ? "is-active" : ""} type="button" role="tab" aria-selected={tab === "salary"} onClick={() => setTab("salary")}>
              Lịch sử lương thỏa thuận
            </button>
          ) : null}
        </div>
        <div className="employee-profile-panel-actions">
          {tab === "salary" && salary?.permissions.canManage ? (
            <button className="salary-history-add" type="button" onClick={() => setAdding(true)}>
              <Plus size={14} weight="duotone" aria-hidden="true" />
              Thêm mức lương
            </button>
          ) : null}
          {tab === "work" ? workActions : null}
          <CollapseButton label="quá trình làm việc và lương" />
        </div>
      </header>

      {tab === "work" ? workTimeline : null}

      {tab === "salary" ? (
        salaryError ? (
          <p className="account-dialog-error salary-history-message" role="alert">{salaryError}</p>
        ) : visible.length === 0 ? (
          <p className="salary-history-message">Chưa có mức lương nào{salary?.permissions.canManage ? ". Bấm “Thêm mức lương” để nhập." : "."}</p>
        ) : (
          <>
            <ol className="salary-history">
              {visible.map((profile, index) => (
                <SalaryEntry key={profile.id} profile={profile} isCurrent={salary?.current?.id === profile.id} defaultOpen={index === 0} />
              ))}
            </ol>
            {replaced.length ? (
              <details className="salary-history-replaced">
                <summary>{replaced.length} mức đã được nhập lại trong cùng ngày</summary>
                <ol className="salary-history">
                  {replaced.map((profile) => (
                    <SalaryEntry key={profile.id} profile={profile} isCurrent={false} defaultOpen={false} />
                  ))}
                </ol>
              </details>
            ) : null}
          </>
        )
      ) : null}

      {adding && salary ? <AddSalaryDialog employeeId={employeeId} components={components} today={salary.today} onClose={() => setAdding(false)} /> : null}
    </section>
  );
}
