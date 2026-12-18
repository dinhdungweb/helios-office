"use client";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { FormInput, FormTextarea, ModalDialog } from "@/components/ui/primitives";
import { saveWorkflowTemplate } from "@/lib/workflow-actions";
import { UNIT_LABEL, type WorkflowDefinition, type WorkflowTaskNode, type WorkflowTemplateDetail } from "@/lib/workflows";
import { WorkflowDiagram } from "./workflow-diagram";
import { WorkflowFormBuilder } from "./workflow-form-builder";
import { WorkflowPeoplePicker } from "./workflow-people-picker";
import css from "./workflow.module.css";

const emptyDefinition = (): WorkflowDefinition => ({ form: { name: "", alias: "", fields: [] }, manager: { mode: "creator", employeeIds: [] }, allowManagerChange: false, followerIds: [], nodes: [] });

// WF-02 / WF-04: Trial's "Thêm mới quy trình" — general fields above, the diagram below. The
// process node holds the manager and the form; each Công việc node its people and time.
export function WorkflowTemplateEditor({ initial }: { initial?: WorkflowTemplateDetail }) {
  const router = useRouter();
  const [code, setCode] = useState(initial?.code ?? "");
  const [status, setStatus] = useState<"active" | "paused">(initial?.status ?? "active");
  const [name, setName] = useState(initial?.name ?? "");
  const [groupName, setGroupName] = useState(initial?.groupName ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [definition, setDefinition] = useState<WorkflowDefinition>(initial?.definition ?? emptyDefinition());
  const [labels, setLabels] = useState<Record<string, string>>(initial?.referenceLabels.employees ?? {});
  const [editing, setEditing] = useState<"process" | number | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (error) errorRef.current?.scrollIntoView({ block: "nearest" }); }, [error]);

  const save = (draft: boolean) => {
    setError("");
    if (!name.trim()) { setError("Tên quy trình chưa nhập."); return; }
    start(async () => {
      const result = await saveWorkflowTemplate({ code: code.trim(), name: name.trim(), groupName: groupName.trim(), status: draft ? "paused" : status, description, definition, version: initial?.version }, initial?.id);
      if (!result.ok) { setError(result.error); return; }
      router.push(`/apps/workflow-workflow-workflow/view?ID=${result.data.id}` as Route);
      router.refresh();
    });
  };
  const setNode = (index: number, node: WorkflowTaskNode) => setDefinition((current) => ({ ...current, nodes: current.nodes.map((item, i) => i === index ? node : item) }));

  return <main className={`${css.page} ${css.form}`}>
    <section className={css.section} aria-labelledby="wf-info">
      <h2 id="wf-info">Thông tin chung</h2>
      <div className={css.narrow}>
        <div className={css.row}>
          <label className={css.field}><span>Mã quy trình</span><FormInput value={code} maxLength={50} onChange={(event) => setCode(event.target.value)} /></label>
          <div className={css.field}><span>Trạng thái <b>*</b></span><FormSelect ariaLabel="Trạng thái" menuLabel="Trạng thái" placeholder="Trạng thái" value={status} onValueChange={(value) => setStatus(value as "active" | "paused")} options={[{ value: "active", label: "Hoạt động" }, { value: "paused", label: "Tạm dừng" }]} /></div>
        </div>
        <label className={css.field}><span>Tên quy trình <b>*</b></span><FormInput value={name} maxLength={200} onChange={(event) => setName(event.target.value)} /></label>
        <label className={css.field}><span>Nhóm quy trình</span><FormInput value={groupName} maxLength={200} onChange={(event) => setGroupName(event.target.value)} /></label>
        <label className={css.field}><span>Mô tả</span><FormTextarea value={description} maxLength={500} rows={3} placeholder="Mô tả ngắn gọn mục đích, ý nghĩa của quy trình này (tối đa 500 kí tự)." onChange={(event) => setDescription(event.target.value)} /><small className={css.counter}>{description.length}/500</small></label>
      </div>
    </section>
    <section className={css.section} aria-labelledby="wf-setting">
      <h2 id="wf-setting">Cài đặt quy trình</h2>
      <p style={{ margin: "0 0 var(--space-5)" }}>Cài đặt</p>
      <WorkflowDiagram editable processName={name} nodes={definition.nodes}
        onOpenProcess={() => setEditing("process")}
        onOpenNode={(index) => setEditing(index)}
        onAddNode={() => {
          setEditing(definition.nodes.length);
          setDefinition((current) => ({ ...current, nodes: [...current.nodes, { id: crypto.randomUUID(), type: "task", name: "Công việc", assigneeIds: [], duration: 1, unit: "day", description: "" }] }));
        }}
        onRemoveNode={(index) => setDefinition((current) => ({ ...current, nodes: current.nodes.filter((_, i) => i !== index) }))}
        onMoveNode={(index, offset) => setDefinition((current) => {
          const nodes = [...current.nodes];
          [nodes[index], nodes[index + offset]] = [nodes[index + offset], nodes[index]];
          return { ...current, nodes };
        })} />
      <p className={css.diagramHint}>Bấm vào node &quot;{name || "Công việc quy trình"}&quot; để cài người quản lý và form; bấm + để thêm công việc, bấm vào công việc để cài người thực hiện và thời gian.</p>
    </section>
    {error && <p className={css.error} role="alert" ref={errorRef}>{error}</p>}
    <footer className={css.footer}>
      <button className="primary-button" type="button" disabled={pending} onClick={() => save(false)}>{pending ? "ĐANG CẬP NHẬT…" : "CẬP NHẬT"}</button>
      <button className="secondary-button" type="button" disabled={pending} onClick={() => router.push((initial ? `/apps/workflow-workflow-workflow/view?ID=${initial.id}` : "/workflow") as Route)}>HỦY BỎ</button>
      <button className="secondary-button" type="button" disabled={pending} onClick={() => save(true)}>LƯU NHÁP</button>
    </footer>
    {editing === "process" && <ProcessDialog name={name} definition={definition} labels={labels} onClose={() => setEditing(null)}
      onApply={(next, nextLabels) => { setDefinition(next); setLabels((current) => ({ ...current, ...nextLabels })); setEditing(null); }} />}
    {typeof editing === "number" && definition.nodes[editing] && <TaskDialog node={definition.nodes[editing]} labels={labels} onClose={() => setEditing(null)}
      onApply={(node) => { setNode(editing, node); setEditing(null); }} />}
  </main>;
}

function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return ref;
}

function ProcessDialog({ name, definition, labels, onApply, onClose }: { name: string; definition: WorkflowDefinition; labels: Record<string, string>; onApply: (definition: WorkflowDefinition, labels: Record<string, string>) => void; onClose: () => void }) {
  const dialog = useModal();
  const [tab, setTab] = useState<"info" | "form">("info");
  const [draft, setDraft] = useState(definition);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState("");
  const apply = () => {
    if (draft.manager.mode === "employees" && !draft.manager.employeeIds.length) { setTab("info"); setError("Chọn người quản lý công việc sinh ra bởi quy trình."); return; }
    onApply(draft, {});
  };
  return <ModalDialog ref={dialog} title="Công việc quy trình" className={css.dialog} onCloseRequest={onClose} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className={css.dialogForm}>
      <div className={css.dialogBody}>
        <div className={css.dialogTabs} role="tablist">
          <button type="button" role="tab" aria-selected={tab === "info"} onClick={() => setTab("info")}>Thông tin chung</button>
          <button type="button" role="tab" aria-selected={tab === "form"} onClick={() => setTab("form")}>Tùy chỉnh Form</button>
        </div>
        {tab === "info" ? <div className={css.narrow}>
          <label className={css.field}><span>Tên quy trình <b>*</b></span><FormInput value={name} disabled /></label>
          <div className={css.field}><span>Người quản lý công việc sinh ra bởi quy trình <b>*</b></span>
            <FormSelect ariaLabel="Người quản lý công việc sinh ra bởi quy trình" menuLabel="Người quản lý" placeholder="Người quản lý" value={draft.manager.mode} onValueChange={(mode) => setDraft({ ...draft, manager: { mode: mode as "creator" | "employees", employeeIds: [] } })}
              options={[{ value: "creator", label: "Người tạo công việc" }, { value: "employees", label: "Chọn nhân sự" }]} />
          </div>
          {draft.manager.mode === "employees" && <WorkflowPeoplePicker label="Nhân sự quản lý" value={draft.manager.employeeIds} known={labels} onChange={(ids) => setDraft({ ...draft, manager: { mode: "employees", employeeIds: ids } })} />}
          <FormCheckbox label="Cho phép thay đổi người quản lý khi tạo công việc" checked={draft.allowManagerChange} onChange={(event) => setDraft({ ...draft, allowManagerChange: event.target.checked })} />
          <WorkflowPeoplePicker label="Người theo dõi" multiple value={draft.followerIds} known={labels} onChange={(ids) => setDraft({ ...draft, followerIds: ids })} />
        </div> : <div className={css.narrow} style={{ maxWidth: "none" }}>
          <div className={css.field}><span>Cấu hình trường dữ liệu</span>
            <div><button className="primary-button" type="button" onClick={() => setBuilding(true)}>{draft.form.fields.length ? "SỬA FORM" : "TẠO FORM"}</button></div>
          </div>
          <div className={css.field}><span>Từ khóa của trường tùy chỉnh</span>
            <table className={css.keywords}><thead><tr><th>Từ khóa</th><th>Tên trường</th></tr></thead>
              <tbody>{draft.form.fields.length ? draft.form.fields.map((field) => <tr key={field.id}><td>{`{${draft.form.alias ? `${draft.form.alias}.` : ""}${field.alias}}`}</td><td>{field.name}</td></tr>) : <tr><td colSpan={2} className={css.muted}>Chưa có trường nào.</td></tr>}</tbody>
            </table>
          </div>
        </div>}
        {error && <p className={css.error} role="alert">{error}</p>}
      </div>
      <footer className={css.dialogFooter}>
        <button className="secondary-button" type="button" onClick={onClose}>HỦY BỎ</button>
        <button className="primary-button" type="button" onClick={apply}>ÁP DỤNG</button>
      </footer>
    </div>
    {building && <WorkflowFormBuilder form={draft.form} onClose={() => setBuilding(false)} onSave={(form) => { setDraft({ ...draft, form }); setBuilding(false); }} />}
  </ModalDialog>;
}

function TaskDialog({ node, labels, onApply, onClose }: { node: WorkflowTaskNode; labels: Record<string, string>; onApply: (node: WorkflowTaskNode) => void; onClose: () => void }) {
  const dialog = useModal();
  const [draft, setDraft] = useState(node);
  const [error, setError] = useState("");
  const apply = () => {
    if (!draft.name.trim()) { setError("Nhập tên công việc."); return; }
    if (!draft.assigneeIds.length) { setError("Chọn người, bộ phận thực hiện."); return; }
    if (!Number.isInteger(draft.duration) || draft.duration < 0 || draft.duration > 10000) { setError("Thời gian phải là số nguyên từ 0 đến 10000."); return; }
    onApply({ ...draft, name: draft.name.trim() });
  };
  return <ModalDialog ref={dialog} title="Công việc" className={css.dialog} onCloseRequest={onClose} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className={css.dialogForm}>
      <div className={css.dialogBody}>
        <div className={css.narrow}>
          <label className={css.field}><span>Tên công việc <b>*</b></span><FormInput value={draft.name} maxLength={200} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
          <WorkflowPeoplePicker label="Người, bộ phận thực hiện" placeholder="Chọn người dùng" creatorOption multiple value={draft.assigneeIds} known={labels} onChange={(ids) => setDraft({ ...draft, assigneeIds: ids })} />
          <div className={css.row}>
            <label className={css.field}><span>Thời gian</span><FormInput inputMode="numeric" value={String(draft.duration)} onChange={(event) => setDraft({ ...draft, duration: event.target.value === "" ? 0 : Number(event.target.value.replace(/\D/g, "")) })} /></label>
            <div className={css.field}><span>Đơn vị</span><FormSelect ariaLabel="Đơn vị" menuLabel="Đơn vị" placeholder="Đơn vị" value={draft.unit} onValueChange={(unit) => setDraft({ ...draft, unit: unit as "hour" | "day" })} options={[{ value: "day", label: UNIT_LABEL.day }, { value: "hour", label: UNIT_LABEL.hour }]} /></div>
          </div>
          <label className={css.field}><span>Mô tả</span><FormTextarea value={draft.description} maxLength={2000} rows={4} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
        </div>
        {error && <p className={css.error} role="alert">{error}</p>}
      </div>
      <footer className={css.dialogFooter}>
        <button className="secondary-button" type="button" onClick={onClose}>HỦY BỎ</button>
        <button className="primary-button" type="button" onClick={apply}>CẬP NHẬT</button>
      </footer>
    </div>
  </ModalDialog>;
}
