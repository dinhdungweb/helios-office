"use client";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { FormTextarea, ModalDialog } from "@/components/ui/primitives";
import { EmployeeCustomValueInput } from "@/components/user/employee-custom-value-input";
import { CheckCircle, X as XCircle } from "@/lib/icons";
import { actOnWorkflowTask, updateWorkflowRunForm } from "@/lib/workflow-actions";
import { RUN_STATUS_LABEL, TASK_STATUS_LABEL, formatShortDateTime, type WorkflowField, type WorkflowRunDetail, type WorkflowRunTask } from "@/lib/workflows";
import { WorkflowDiagram } from "./workflow-diagram";
import { searchWorkflowReferences } from "./workflow-people-picker";
import { Progress } from "./workflow-run-list";
import css from "./workflow.module.css";

const DAY = 86_400_000;

function overdue(task: WorkflowRunTask) {
  if (task.status !== "doing" || !task.dueAt) return "";
  const late = Date.now() - new Date(task.dueAt).getTime();
  return late > 0 ? `Quá hạn ${Math.max(1, Math.floor(late / DAY))} ngày` : "";
}

const EVENT_LABEL = { create: "đã tạo công việc quy trình", complete: "đã hoàn thành công việc", cancel: "đã huỷ bỏ công việc", form: "đã cập nhật form" } as const;

function valueText(field: WorkflowField, value: unknown, run: WorkflowRunDetail): string {
  if (value === null || value === undefined || value === "" || (Array.isArray(value) && !value.length)) return "--";
  const list = Array.isArray(value) ? value : [value];
  if (field.type === "user" || field.type === "users") return list.map((id) => run.referenceLabels.employees[String(id)] ?? String(id)).join(", ");
  if (field.type === "department") return list.map((id) => run.referenceLabels.departments[String(id)] ?? String(id)).join(", ");
  if (field.options.length) return list.map((key) => field.options.find((option) => option.value === key)?.label ?? String(key)).join(", ");
  if (field.type === "date" && typeof value === "string") return value.split("-").reverse().join("/");
  if (field.type === "money" && typeof value === "string") return Number(value).toLocaleString("vi-VN");
  return list.map(String).join(", ");
}

// WF-06: Trial's process page — Chi tiết (diagram, Công việc con, Luồng xử lý) and Tài liệu & Form.
export function WorkflowRunDetailBoard({ run }: { run: WorkflowRunDetail }) {
  const router = useRouter();
  const [tab, setTab] = useState<"detail" | "form">("detail");
  const [acting, setActing] = useState<{ task: WorkflowRunTask; action: "complete" | "cancel" } | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>(run.formValues);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  // A refresh brings the new version: keep the open tab, take the saved values.
  const [seenVersion, setSeenVersion] = useState(run.version);
  if (seenVersion !== run.version) { setSeenVersion(run.version); setValues(run.formValues); }
  const people = run.referenceLabels.employees;
  const name = (id: string | null) => (id ? people[id] ?? "--" : "--");
  const fields = run.definition.form.fields;
  const saveForm = () => {
    setMessage("");
    start(async () => {
      const result = await updateWorkflowRunForm(run.id, run.version, values);
      if (!result.ok) { setMessage(result.error); return; }
      setMessage("Đã lưu form.");
      router.refresh();
    });
  };
  return <main className={css.page}>
    <nav className={css.tabs} aria-label={run.title}>
      <button type="button" role="tab" aria-selected={tab === "detail"} onClick={() => setTab("detail")}>Chi tiết</button>
      <button type="button" role="tab" aria-selected={tab === "form"} onClick={() => setTab("form")}>Tài liệu &amp; Form</button>
      <span className={css.headerActions}><span className={css.pill} data-status={run.status}>{RUN_STATUS_LABEL[run.status]}</span></span>
    </nav>
    {message && <p className={css.error} role={message === "Đã lưu form." ? "status" : "alert"} style={message === "Đã lưu form." ? { color: "#138a2c" } : undefined}>{message}</p>}
    {tab === "detail" ? <>
      <section className={css.section}><WorkflowDiagram processName={run.title} nodes={run.definition.nodes} tasks={run.tasks} /></section>
      <div className={css.detailGrid}>
        <section className={css.card} aria-labelledby="run-tasks">
          <header className={css.cardHead} id="run-tasks">Công việc con</header>
          <div className={css.tableScroll}><table className={css.table} style={{ minWidth: 980 }}>
            <thead><tr><th>Tên công việc</th><th>Người thực hiện</th><th>Hành động</th><th className={css.center}>Trạng thái</th><th>Tiến độ</th><th>Bắt đầu thực tế</th><th>Kết thúc dự kiến</th><th>Kết thúc thực tế</th><th>Hạn</th></tr></thead>
            <tbody>
              {run.tasks.filter((task) => task.status !== "waiting" && task.status !== "skipped").map((task) => <tr key={task.id}>
                <td className={css.wrap}>{task.name}{task.note && <><br /><small className={css.muted}>{task.note}</small></>}</td>
                <td className={css.wrap}>{task.assigneeIds.map(name).join(", ")}</td>
                <td>{task.canAct ? <span className={css.actions}>
                  <button type="button" className={css.ok} onClick={() => setActing({ task, action: "complete" })}><CheckCircle size={14} />Hoàn thành</button>
                  <button type="button" className={css.cancel} onClick={() => setActing({ task, action: "cancel" })}><XCircle size={14} />Huỷ bỏ</button>
                </span> : "--"}</td>
                <td className={css.center}><span className={css.pill} data-status={task.status}>{TASK_STATUS_LABEL[task.status]}</span></td>
                <td><Progress value={task.status === "done" ? 100 : 0} /></td>
                <td>{formatShortDateTime(task.startedAt)}</td>
                <td>{formatShortDateTime(task.dueAt)}</td>
                <td>{formatShortDateTime(task.finishedAt)}</td>
                <td>{overdue(task) ? <span className={css.pill} style={{ background: "#fde4e4", color: "#c62828" }}>{overdue(task)}</span> : "--"}</td>
              </tr>)}
            </tbody>
          </table></div>
        </section>
        <div style={{ display: "grid", gap: "var(--space-6)", alignContent: "start" }}>
          <section className={css.card} aria-labelledby="run-info">
            <header className={css.cardHead} id="run-info">Thông tin</header>
            <dl className={`${css.cardBody} ${css.info}`} style={{ gridTemplateColumns: "130px 1fr" }}>
              <dt>Mã công việc</dt><dd>{run.code}</dd>
              <dt>Quy trình</dt><dd>{run.template.code ? `${run.template.code} - ` : ""}{run.template.name} (phiên bản {run.templateVersion})</dd>
              <dt>Người quản lý</dt><dd>{name(run.managerId)}</dd>
              <dt>Người theo dõi</dt><dd>{run.followerIds.length ? run.followerIds.map(name).join(", ") : "--"}</dd>
              <dt>Người tạo</dt><dd>{name(run.createdById)}</dd>
              <dt>Bắt đầu</dt><dd>{formatShortDateTime(run.startAt)}</dd>
              <dt>Kết thúc dự kiến</dt><dd>{formatShortDateTime(run.endAt)}</dd>
              <dt>Tiến độ</dt><dd><Progress value={run.progress} /></dd>
            </dl>
          </section>
          <History run={run} />
        </div>
      </div>
    </> : <div className={css.detailGrid}>
      <section className={css.card} aria-labelledby="run-form">
        <header className={css.cardHead} id="run-form">Form{run.definition.form.name ? ` — ${run.definition.form.name}` : ""}</header>
        <div className={css.cardBody}>
          {fields.length ? <div className={css.formValues}>
            {fields.map((field) => <div key={field.id} style={{ width: `${field.width}%` }}>
              <label>{field.name}{field.required && <b style={{ color: "#d33", fontWeight: 400 }}> *</b>}</label>
              {run.canEditForm ? <EmployeeCustomValueInput field={field} value={values[field.id]} onChange={(value) => setValues((current) => ({ ...current, [field.id]: value }))} disabled={pending} searchReferences={searchWorkflowReferences} />
                : field.type === "tableplus" ? <TableValue field={field} value={values[field.id]} run={run} /> : <span>{valueText(field, values[field.id], run)}</span>}
              {field.hint && <small className={css.muted}>{field.hint}</small>}
            </div>)}
          </div> : <p className={css.muted}>Quy trình không có form.</p>}
          {run.canEditForm && fields.length > 0 && <div style={{ marginTop: "var(--space-8)" }}><button className="primary-button" type="button" disabled={pending} onClick={saveForm}>{pending ? "ĐANG CẬP NHẬT…" : "CẬP NHẬT"}</button></div>}
        </div>
      </section>
      <History run={run} title="Lịch sử hoạt động" />
    </div>}
    {acting && <ActionDialog run={run} task={acting.task} action={acting.action} onClose={() => setActing(null)} />}
    <p style={{ margin: "var(--space-6) var(--space-8)" }}><Link href={"/apps/work-process-process" as Route}>← Danh sách quy trình</Link></p>
  </main>;
}

function TableValue({ field, value, run }: { field: WorkflowField; value: unknown; run: WorkflowRunDetail }) {
  const rows = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
  if (!rows.length) return <span>--</span>;
  return <table className={css.keywords}><thead><tr><th>STT</th>{field.children.map((child) => <th key={child.id}>{child.name}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index}><td>{index + 1}</td>{field.children.map((child) => <td key={child.id}>{valueText({ ...child, id: child.id!, alias: "", width: 100 }, row[child.id!], run)}</td>)}</tr>)}</tbody></table>;
}

function History({ run, title = "Luồng xử lý" }: { run: WorkflowRunDetail; title?: string }) {
  const task = (id: string | null) => run.tasks.find((item) => item.id === id);
  return <section className={css.card} aria-labelledby={`run-history-${title}`}>
    <header className={css.cardHead} id={`run-history-${title}`}>{title}</header>
    <ol className={`${css.cardBody} ${css.timeline}`}>
      {run.events.map((event) => <li key={event.id}>
        <strong>{task(event.taskId)?.name ?? run.title}</strong>
        <span><b>{event.actorId ? run.referenceLabels.employees[event.actorId] ?? "--" : "--"}</b> {EVENT_LABEL[event.action] ?? event.action}</span>
        <small>{formatShortDateTime(event.createdAt)}</small>
        {event.note && <span>{event.note}</span>}
      </li>)}
    </ol>
  </section>;
}

function ActionDialog({ run, task, action, onClose }: { run: WorkflowRunDetail; task: WorkflowRunTask; action: "complete" | "cancel"; onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => { dialog.current?.showModal(); }, []);
  const confirm = () => start(async () => {
    const result = await actOnWorkflowTask(run.id, task.id, action, run.version, note);
    if (!result.ok) { setError(result.error); return; }
    onClose();
    router.refresh();
  });
  return <ModalDialog ref={dialog} title={action === "complete" ? "Hoàn thành" : "Huỷ bỏ"} className={css.dialog} style={{ width: "min(520px, calc(100vw - 24px))" }} onCloseRequest={() => { if (!pending) onClose(); }} onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }}>
    <div className={css.dialogForm}>
      <div className={css.dialogBody}>
        <p>{action === "complete" ? `Hoàn thành công việc "${task.name}"${run.tasks.some((item) => item.sortOrder > task.sortOrder) ? " và chuyển sang bước tiếp theo" : " và kết thúc quy trình"}?` : `Huỷ bỏ công việc "${task.name}"? Quy trình sẽ chuyển sang Hủy.`}</p>
        <label className={css.field}><span>Ghi chú</span><FormTextarea value={note} maxLength={2000} rows={3} onChange={(event) => setNote(event.target.value)} /></label>
        {error && <p className={css.error} role="alert">{error}</p>}
      </div>
      <footer className={css.dialogFooter}>
        <button className="secondary-button" type="button" disabled={pending} onClick={onClose}>HỦY BỎ</button>
        <button className="primary-button" type="button" disabled={pending} onClick={confirm}>{pending ? "ĐANG CẬP NHẬT…" : "XÁC NHẬN"}</button>
      </footer>
    </div>
  </ModalDialog>;
}
