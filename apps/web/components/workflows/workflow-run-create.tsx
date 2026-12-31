"use client";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { FormTimePicker } from "@/components/ui/form-time-picker";
import { FormInput } from "@/components/ui/primitives";
import { createWorkflowRun, getWorkflowRunTemplate } from "@/lib/workflow-actions";
import { formatShortDateTime, type WorkflowRunTemplate } from "@/lib/workflows";
import { WorkflowDiagram } from "./workflow-diagram";
import { WorkflowPeoplePicker } from "./workflow-people-picker";
import css from "./workflow.module.css";

type TemplateOption = { id: string; name: string; code: string | null; groupName: string };

function nowParts() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour") === "24" ? "00" : get("hour")}:${get("minute")}` };
}

// WF-05: Trial's "Tạo mới quy trình". The form of the template is filled later, in
// "Tài liệu & Form" of the process, as Trial does.
export function WorkflowRunCreateBoard({ templates, initialTemplateId, me }: { templates: TemplateOption[]; initialTemplateId?: string; me: { id: string; name: string } | null }) {
  const router = useRouter();
  const start = nowParts();
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [templateId, setTemplateId] = useState(initialTemplateId ?? "");
  const [template, setTemplate] = useState<WorkflowRunTemplate | null>(null);
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [managerId, setManagerId] = useState("");
  const [followerIds, setFollowerIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [pending, submit] = useTransition();

  useEffect(() => {
    if (!templateId) return;
    let alive = true;
    getWorkflowRunTemplate(templateId).then((result) => {
      if (!alive) return;
      setLoading(false);
      if (!result.ok) { setError(result.error); setTemplate(null); return; }
      setTemplate(result.data);
      const manager = result.data.definition.manager;
      setManagerId(manager.mode === "employees" ? manager.employeeIds[0] ?? "" : me?.id ?? "");
      setFollowerIds(result.data.definition.followerIds);
    }).catch(() => { if (alive) { setLoading(false); setError("Không tải được quy trình. Thử lại sau."); } });
    return () => { alive = false; };
  }, [templateId, me?.id]);

  const startAt = date && time ? `${date}T${time}:00+07:00` : "";
  const totalMillis = template?.definition.nodes.reduce((sum, node) => sum + node.duration * (node.unit === "hour" ? 3_600_000 : 86_400_000), 0) ?? 0;
  const endAt = startAt ? new Date(new Date(startAt).getTime() + totalMillis).toISOString() : null;
  const labels = { ...(template?.referenceLabels.employees ?? {}), ...(me ? { [me.id]: me.name } : {}) };
  const options = templates.map((item) => ({ value: item.id, label: `${item.code ? `${item.code} - ` : ""}${item.name}`, description: item.groupName || "Khác" }));

  const save = () => {
    setError("");
    if (!title.trim()) { setError("Nhập tên công việc."); return; }
    if (!templateId) { setError("Chọn quy trình áp dụng."); return; }
    if (!managerId) { setError("Chọn người quản lý."); return; }
    submit(async () => {
      const result = await createWorkflowRun({ templateId, title: title.trim(), startAt: startAt ? new Date(startAt).toISOString() : undefined, managerId, followerIds, formValues: {}, code: template?.codeEditable && code.trim() ? code.trim() : undefined });
      if (!result.ok) { setError(result.error); return; }
      router.push(`/apps/work-process-process/view?ID=${result.data.id}` as Route);
    });
  };

  return <main className={`${css.page} ${css.form}`}>
    <section className={css.section} aria-labelledby="run-info">
      <h2 id="run-info">Thông tin chung</h2>
      <div className={css.narrow}>
        <div className={css.row}>
          <label className={css.field} style={{ flex: "0 0 150px" }}><span>Mã công việc</span><FormInput value={template?.codeEditable ? code : ""} maxLength={60} placeholder="Tự sinh" disabled={!template?.codeEditable} onChange={(event) => setCode(event.target.value)} /></label>
          <label className={css.field}><span>Tên công việc <b>*</b></span><FormInput value={title} maxLength={300} onChange={(event) => setTitle(event.target.value)} placeholder="Nhập tên công việc" /></label>
        </div>
        <div className={css.field}><span>Áp dụng quy trình <b>*</b></span>
          <FormSelect ariaLabel="Áp dụng quy trình" menuLabel="Áp dụng quy trình" placeholder="Chọn quy trình" value={templateId} onValueChange={(value) => { setTemplateId(value); setTemplate(null); setLoading(Boolean(value)); setError(""); }} options={options} />
        </div>
        <div className={css.row} data-stack>
          <div className={css.field} style={{ flex: "0 0 270px" }}><span>Bắt đầu</span><div className={css.row}><FormTimePicker ariaLabel="Giờ bắt đầu" value={time} onValueChange={setTime} /><FormDatePicker ariaLabel="Ngày bắt đầu" placeholder="dd/mm/yyyy" value={date} onValueChange={setDate} /></div></div>
          <label className={css.field}><span>Kết thúc</span><FormInput value={template ? formatShortDateTime(endAt) : ""} disabled aria-label="Kết thúc dự kiến" /></label>
        </div>
        <WorkflowPeoplePicker label="Người quản lý *" value={managerId ? [managerId] : []} known={labels} disabled={!template || !template.definition.allowManagerChange} onChange={(ids) => setManagerId(ids[0] ?? "")} />
        <WorkflowPeoplePicker label="Người theo dõi/phối hợp thực hiện" multiple value={followerIds} known={labels} onChange={setFollowerIds} />
      </div>
    </section>
    <section className={css.section} aria-labelledby="run-flow">
      <h2 id="run-flow">Quy trình</h2>
      {template ? <WorkflowDiagram processName={template.name} nodes={template.definition.nodes} /> : <p className={css.muted}><i>{loading ? "Đang tải quy trình…" : "Chưa chọn quy trình"}</i></p>}
    </section>
    {error && <p className={css.error} role="alert">{error}</p>}
    <footer className={css.footer}>
      <button className="primary-button" type="button" disabled={pending || loading} onClick={save}>{pending ? "ĐANG CẬP NHẬT…" : "CẬP NHẬT"}</button>
      <button className="secondary-button" type="button" disabled={pending} onClick={() => router.push("/apps/work-process-process" as Route)}>HỦY BỎ</button>
    </footer>
  </main>;
}
