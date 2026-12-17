"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { FormSelect } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import { Plus, X } from "@/lib/icons";
import { createOvertimeReasonAction, overtimeReasonTargetsAction } from "@/lib/request-actions";
import type { OvertimeReasonChoice, OvertimeReasonTargets, ReasonDraft } from "@/lib/request-format";
import { RequestTimeField } from "./request-date-time-fields";
import { RequestSelectField, RequestTextArea } from "./request-fields";
import css from "./overtime-reason-field.module.css";

function ReasonDialog({ initial, close, created }: {
  initial: string; close: () => void; created: (choice?: OvertimeReasonChoice) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [targets, setTargets] = useState<OvertimeReasonTargets>();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState<ReasonDraft>({
    name: initial, active: true, requiredPunches: false, period: "week",
    departmentIds: [], positionIds: [], accountIds: [], description: "", breaks: []
  });
  const update = (patch: Partial<ReasonDraft>) => setDraft(prev => ({ ...prev, ...patch }));
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    let active = true;
    overtimeReasonTargetsAction().then(result => {
      if (!active) return;
      if (result.ok) setTargets(result.data);
      else setError(result.error);
    });
    return () => { active = false; dialog?.close(); };
  }, []);
  const submit = () => {
    if (!draft.name.trim()) return setError("Hãy nhập lý do làm thêm.");
    if (draft.breaks.some(row => !row.fromTime || !row.toTime || row.fromTime === row.toTime)) return setError("Hãy kiểm tra giờ nghỉ từ và giờ nghỉ đến.");
    start(async () => {
      setError("");
      const result = await createOvertimeReasonAction(draft);
      if (!result.ok) return setError(result.error);
      created(result.data.active ? { ...result.data, breaks: draft.breaks } : undefined);
    });
  };
  const scope = (key: keyof OvertimeReasonTargets, field: "departmentIds" | "positionIds" | "accountIds", label: string, placeholder: string) =>
    <div className="leave-field request-outline-field">
      <span title={field === "accountIds" ? "Người được chọn luôn được áp dụng, kể cả ngoài phòng ban hoặc vị trí đã chọn." : "Để trống để áp dụng cho tất cả."}>{label}</span>
      <AssignmentMultiSelect label={placeholder} disabled={!targets} options={(targets?.[key] ?? []).map(item => ({ value: item.id, label: item.name }))}
        value={draft[field]} onChange={ids => update({ [field]: ids })} />
    </div>;
  return createPortal(<ModalDialog ref={ref} className={css.dialog} title="Tạo mới lý do làm thêm"
    onCancel={event => { event.preventDefault(); if (!pending) close(); }} onCloseRequest={() => { if (!pending) close(); }}>
    <form className="leave-create-form" onSubmit={event => { event.preventDefault(); event.stopPropagation(); if (!pending && targets) submit(); }}>
      <fieldset className={css.body} disabled={pending}>
        <div className={css.first}>
          <label className="leave-field request-outline-field"><span>Lý do làm thêm <strong>*</strong></span>
            <input required autoFocus placeholder="Nhập lý do" maxLength={300} value={draft.name} onChange={event => update({ name: event.target.value })} />
          </label>
          <RequestSelectField outlined label="Trạng thái" required placeholder="Trạng thái" value={draft.active ? "yes" : "no"}
            options={[{ value: "yes", label: "Hoạt động" }, { value: "no", label: "Không hoạt động" }]} onValueChange={value => update({ active: value === "yes" })} />
        </div>
        <div className={css.three}>
          <label className="leave-field request-outline-field"><span>Tối đa</span><input type="number" min={1} step={1} placeholder="1"
            value={draft.maximum ?? ""} onChange={e => update({ maximum: e.target.value ? Number(e.target.value) : undefined })} /></label>
          <RequestSelectField outlined label="Đơn vị" placeholder="Đơn vị" value={draft.period}
            options={[{ value: "week", label: "Lần/Tuần" }, { value: "month", label: "Lần/Tháng" }]} onValueChange={value => update({ period: value === "month" ? "month" : "week" })} />
          <RequestSelectField outlined required label="Yêu cầu chốt" placeholder="Yêu cầu chốt" value={draft.requiredPunches ? "yes" : "no"}
            options={[{ value: "yes", label: "Có" }, { value: "no", label: "Không" }]} onValueChange={value => update({ requiredPunches: value === "yes" })} />
        </div>
        <div className={css.pair}>{scope("departments", "departmentIds", "Phòng ban áp dụng", "Chọn phòng ban")}
          {scope("positions", "positionIds", "Vị trí áp dụng", "Chọn vị trí")}</div>
        {scope("accounts", "accountIds", "Người áp dụng", "Chọn người dùng")}
        <RequestTextArea value={draft.description} onValueChange={description => update({ description })} />
        <div className={css.breaks}>
          <span title="Khoảng nghỉ giao với giờ làm thêm được trừ khi tính công.">Thời gian nghỉ</span>
          {draft.breaks.map((row, index) => <div key={index} className={css.breakRow}>
            <button type="button" className="icon-button" aria-label={`Bỏ giờ nghỉ ${index + 1}`} onClick={() => update({ breaks: draft.breaks.filter((_, i) => i !== index) })}><X size={16}/></button>
            <RequestTimeField label="Nghỉ từ" value={row.fromTime} onValueChange={fromTime => update({ breaks: draft.breaks.map((item, i) => i === index ? { ...item, fromTime } : item) })} />
            <RequestTimeField label="Nghỉ đến" value={row.toTime} onValueChange={toTime => update({ breaks: draft.breaks.map((item, i) => i === index ? { ...item, toTime } : item) })} />
          </div>)}
          <button type="button" className="leave-add-time" aria-label="Thêm giờ nghỉ" onClick={() => update({ breaks: [...draft.breaks, { fromTime: "", toTime: "" }] })}><Plus size={16}/></button>
        </div>
        {error && <p role="alert" className="leave-preview-error">{error}</p>}
      </fieldset>
      <footer className={css.footer}>
        <button type="submit" className="primary-button" disabled={!targets || pending}>CẬP NHẬT</button>
        <button type="button" className="secondary-button" disabled={pending} onClick={close}>HỦY BỎ</button>
      </footer>
    </form>
  </ModalDialog>, document.body);
}

export function OvertimeReasonField({ value, previous, choices, allowCreate, required, change, refresh }: {
  value?: string; previous?: string; choices: OvertimeReasonChoice[]; allowCreate?: boolean; required?: boolean;
  change: (choice?: OvertimeReasonChoice) => void; refresh: () => void;
}) {
  const [creating, setCreating] = useState<string>();
  const options = choices.map(item => ({ value: item.id, label: item.name }));
  if (previous && !choices.some(item => item.id === value)) options.push({ value: value || "legacy", label: previous });
  return <div className="leave-field request-outline-field">
    <span>Lý do{required && <> <strong>*</strong></>}</span>
    <FormSelect ariaLabel="Lý do" menuLabel="Lý do" placeholder="Chọn lý do" floating creatable registeredOnly
      value={value ?? (previous ? "legacy" : "")} options={[{ value: "", label: "Chọn lý do" }, ...options]}
      onValueChange={id => { if (id !== "legacy") change(choices.find(item => item.id === id)); }}
      createOptionLabel="Tạo nhanh" onCreateOption={allowCreate ? setCreating : undefined} />
    {creating !== undefined && <ReasonDialog initial={creating} close={() => setCreating(undefined)}
      created={item => { setCreating(undefined); refresh(); if (item) change(item); }} />}
  </div>;
}
