"use client";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { GearSix, Trash } from "@/lib/icons";
import { deleteWorkflowTemplate, setWorkflowTemplateStatus } from "@/lib/workflow-actions";
import { RUN_STATUS_LABEL, formatDateTime, type WorkflowTemplateDetail } from "@/lib/workflows";
import { WorkflowDiagram } from "./workflow-diagram";
import { WORKFLOW_PALETTE } from "./workflow-form-builder";
import css from "./workflow.module.css";

type Tab = "overview" | "flow" | "form";

// WF-02: Trial's template page — Tổng quan, Quy trình, Form tùy chỉnh; Tạm dừng, Cài đặt, Xóa.
export function WorkflowTemplateDetailBoard({ template }: { template: WorkflowTemplateDetail }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const fields = template.definition.form.fields;
  const act = (work: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
    setMessage("");
    start(async () => {
      const result = await work();
      if (!result.ok) { setMessage(result.error ?? "Không thực hiện được."); return; }
      if (after) after(); else router.refresh();
    });
  };
  const peak = Math.max(1, ...template.monthly.map((item) => item.total));
  return <main className={css.page}>
    <nav className={css.tabs} aria-label="Quy trình">
      <button type="button" role="tab" aria-selected={tab === "overview"} onClick={() => setTab("overview")}>Tổng quan</button>
      <button type="button" role="tab" aria-selected={tab === "flow"} onClick={() => setTab("flow")}>Quy trình</button>
      <button type="button" role="tab" aria-selected={tab === "form"} onClick={() => setTab("form")}>Form tùy chỉnh ({fields.length})</button>
      <span className={css.headerActions}>
        <button type="button" disabled={pending} onClick={() => act(() => setWorkflowTemplateStatus(template.id, template.status === "active" ? "paused" : "active", template.version))}>{template.status === "active" ? "Tạm dừng" : "Hoạt động"}</button>
        <Link href={`/apps/workflow-workflow-workflow/update?ID=${template.id}` as Route}><GearSix size={16} />Cài đặt</Link>
        <button type="button" className={css.danger} disabled={pending} onClick={() => { if (window.confirm(`Xóa quy trình ${template.name}?`)) act(() => deleteWorkflowTemplate(template.id, template.version), () => { router.push("/workflow" as Route); router.refresh(); }); }}><Trash size={16} />Xóa</button>
      </span>
    </nav>
    {message && <p className={css.error} role="alert">{message}</p>}
    {tab === "overview" && <>
      <section className={css.card} aria-labelledby="wf-general">
        <header className={css.cardHead} id="wf-general">Thông tin chung</header>
        <dl className={`${css.cardBody} ${css.info}`}>
          <dt>Mã quy trình</dt><dd>{template.code || "--"}</dd>
          <dt>Tên quy trình</dt><dd>{template.name}</dd>
          <dt>Trạng thái</dt><dd>{template.status === "active" ? "Hoạt động" : "Tạm dừng"}</dd>
          <dt>Nhóm quy trình</dt><dd>{template.groupName || "--"}</dd>
          <dt>Tạo bởi</dt><dd>{template.createdBy ?? "--"}</dd>
          <dt>Ngày tạo</dt><dd>{formatDateTime(template.createdAt)}</dd>
          <dt>Chạy lần cuối</dt><dd>{formatDateTime(template.lastRunAt)}</dd>
          <dt>Tổng đã chạy</dt><dd>{template.runCount}</dd>
          <dt>Mô tả</dt><dd>{template.description || "--"}</dd>
        </dl>
      </section>
      <section className={css.card} aria-labelledby="wf-history">
        <header className={css.cardHead} id="wf-history">Lịch sử</header>
        <div className={css.tableScroll}><table className={css.table} style={{ minWidth: 640 }}>
          <thead><tr><th>Bắt đầu</th><th>Tên công việc</th><th className={css.center}>Phiên bản</th><th>Trạng thái</th></tr></thead>
          <tbody>
            {template.runs.map((run) => <tr key={run.id}>
              <td>{formatDateTime(run.startAt)}</td>
              <td className={css.wrap}><Link href={`/apps/work-process-process/view?ID=${run.id}` as Route}>{run.code} - {run.title}</Link></td>
              <td className={css.center}>{run.templateVersion}</td>
              <td><span className={css.pill} data-status={run.status}>{RUN_STATUS_LABEL[run.status]}</span></td>
            </tr>)}
            {!template.runs.length && <tr><td className={css.empty} colSpan={4}><span className="table-empty">Chưa có lần chạy nào.</span></td></tr>}
          </tbody>
        </table></div>
      </section>
      <section className={css.card} aria-labelledby="wf-chart">
        <header className={css.cardHead} id="wf-chart">Thống kê theo tháng</header>
        <div className={css.cardBody}>
          {template.monthly.length ? <div className={css.chart} role="img" aria-label={template.monthly.map((item) => `${item.month}: ${item.total} lần`).join(", ")}>
            {template.monthly.map((item) => <div key={item.month}><span>{item.total}</span><i style={{ height: `${Math.round((item.total / peak) * 110)}px` }} /><span>{item.month.slice(5)}/{item.month.slice(0, 4)}</span></div>)}
          </div> : <p className={css.muted}>Chưa có dữ liệu.</p>}
        </div>
      </section>
    </>}
    {tab === "flow" && <section className={css.section}><WorkflowDiagram processName={template.name} nodes={template.definition.nodes} /></section>}
    {tab === "form" && <section className={css.card}>
      <header className={css.cardHead}>{template.definition.form.name || "Form tùy chỉnh"}{template.definition.form.alias && <span className={css.muted}>{template.definition.form.alias}</span>}</header>
      <div className={css.tableScroll}><table className={css.table} style={{ minWidth: 640 }}>
        <thead><tr><th>Tên trường</th><th>Từ khóa hiển thị</th><th>Loại trường</th><th className={css.center}>Bắt buộc</th><th className={css.center}>Chiều rộng</th></tr></thead>
        <tbody>
          {fields.map((field) => <tr key={field.id}>
            <td>{field.name}</td><td>{`{${field.alias}}`}</td>
            <td>{WORKFLOW_PALETTE.find((item) => item.type === field.type || (field.type === "users" && item.type === "user"))?.label ?? field.type}</td>
            <td className={css.center}>{field.required ? "Có" : "--"}</td><td className={css.center}>{field.width}%</td>
          </tr>)}
          {!fields.length && <tr><td className={css.empty} colSpan={5}><span className="table-empty">Chưa có form. Vào Cài đặt, bấm node công việc quy trình để tạo form.</span></td></tr>}
        </tbody>
      </table></div>
    </section>}
  </main>;
}
