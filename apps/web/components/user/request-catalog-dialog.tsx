"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { FormField, FormInput, ModalDialog } from "@/components/ui/primitives";
import { RichNoteField } from "@/components/ui/rich-note-field";
import { Plus, X } from "@/lib/icons";
import { createRequestCatalogAction, getRequestCatalogTargetsAction, updateRequestCatalogAction } from "@/lib/request-actions";
import type { CatalogPeriod, RequestCatalogDraft, RequestCatalogItem, RequestCatalogTargets } from "@/lib/request-format";
import { Choice, FieldLabel, Targets, yesNo, type Option } from "./request-reason-fields";
import css from "./employment-reasons.module.css";

export type ReasonCatalogKind = "checkin" | "trip" | "transport" | "fee";
const statuses: Option[] = [{ value: "yes", label: "Hoạt động" }, { value: "no", label: "Không hoạt động" }];
const answer = (value?: boolean) => value ? "yes" : "no";
const period = (value: CatalogPeriod, label: string) => ({ value, label: `Lần / ${label}` });

// Words and explanations of the 1Office forms.
const names = { checkin: "Lý do", trip: "Lý do công tác", transport: "Phương tiện", fee: "Tiêu đề" };
const missing = { checkin: "Hãy nhập lý do checkin/out.", trip: "Hãy nhập lý do công tác.", transport: "Hãy nhập tên phương tiện.", fee: "Hãy nhập tiêu đề công tác phí." };
const reasons = {
  checkin: { maximum: "Để hạn chế nhân viên không checkin/out quá nhiều lần trên tuần hoặc tháng", period: "day", periods: [period("day", "Ngày"), period("week", "Tuần"), period("month", "Tháng")] },
  trip: { maximum: "Để hạn chế nhân viên không tạo quá nhiều đơn trong mỗi tuần, tháng hoặc năm", period: "week", periods: [period("week", "Tuần"), period("month", "Tháng"), period("year", "Năm")] }
} as const;
const punchHint = "Nếu lý do công tác của bạn Có yêu cầu chốt vân tay thì bạn cần phải chốt vân tay trong khoảng thời gian bắt đầu công tác và kết thúc công tác";
const unassignedHint = "Bật: những ngày không có phân ca — chưa phân ca, nghỉ tuần hoặc nghỉ lễ — sẽ không được cộng công, dù nhân sự đang trong thời gian công tác. Cài đặt này KHÔNG chặn tạo đơn: đơn công tác dài ngày vẫn tạo bình thường";

type Props = {
  kind: ReasonCatalogKind; item?: RequestCatalogItem; copy?: RequestCatalogItem; initialName?: string; targets?: RequestCatalogTargets | null;
  onClose: () => void; onSaved: (items: RequestCatalogItem[]) => void;
};

export function RequestCatalogDialog({ kind, item, copy, initialName = "", targets: given, onClose, onSaved }: Props) {
  const source = item ?? copy;
  const reason = kind === "checkin" || kind === "trip" ? kind : null;
  const dialog = useRef<HTMLDialogElement>(null);
  const [targets, setTargets] = useState(given ?? null);
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();
  const [rows, setRows] = useState<(RequestCatalogDraft & { key: number })[]>(() => [{
    key: 0, name: item?.name ?? initialName, active: source?.active ?? true,
    ...(kind === "fee" ? { amount: source?.amount ?? null } : {}),
    ...(reason ? {
      maximum: source?.maximum ?? null, period: source?.period ?? reasons[reason].period,
      departmentIds: source?.departmentIds ?? [], positionIds: source?.positionIds ?? [], accountIds: source?.accountIds ?? [], contractTypeIds: source?.contractTypeIds ?? [],
      description: source?.description ?? "",
      ...(reason === "checkin" ? { fined: source?.fined ?? false } : { requiredPunches: source?.requiredPunches ?? true, skipUnassigned: source?.skipUnassigned ?? false })
    } : {})
  }]);
  const [draft] = rows;
  const set = (patch: Partial<RequestCatalogDraft>, key = draft.key) => setRows((current) => current.map((row) => row.key === key ? { ...row, ...patch } : row));

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const needsTargets = Boolean(reason) && !given;
  useEffect(() => {
    if (!needsTargets) return;
    let active = true;
    void getRequestCatalogTargetsAction().then((result) => {
      if (!active) return;
      if (result.ok) setTargets(result.data); else setError(result.error);
    });
    return () => { active = false; };
  }, [needsTargets]);

  const close = () => { if (!saving) onClose(); };
  const save = () => {
    if (rows.some(({ name }) => !name.trim())) return setError(missing[kind]);
    setError("");
    startSaving(async () => {
      const drafts = rows.map(({ key: _key, ...row }) => row);
      const result = item ? await updateRequestCatalogAction(kind, item.id, item.version, drafts[0]) : await createRequestCatalogAction(kind, drafts);
      if (!result.ok) return setError(result.error);
      onSaved(Array.isArray(result.data) ? result.data : [result.data]);
    });
  };
  const status = (row: typeof draft) => <Choice label="Trạng thái" required value={answer(row.active)} options={statuses} disabled={saving} onChange={(value) => set({ active: value === "yes" }, row.key)} />;
  const name = (row: typeof draft) => <FormField className={css.field} label={<FieldLabel text={names[kind]} required />}>
    <FormInput aria-label={names[kind]} placeholder={kind === "fee" ? "Nhập tiêu đề" : kind === "transport" ? "Nhập phương tiện" : "Nhập lý do"} required maxLength={300} value={row.name} disabled={saving}
      onChange={(event) => set({ name: event.target.value }, row.key)} />
  </FormField>;
  const scope = (field: "departmentIds" | "positionIds" | "accountIds" | "contractTypeIds", label: string, hint: string, placeholder: string, options: { id: string; name: string }[] = []) =>
    <Targets label={label} hint={hint} placeholder={placeholder} searchIcon={field === "accountIds"} options={options} value={draft[field] ?? []} disabled={saving || !targets} onChange={(ids) => set({ [field]: ids })} />;

  return createPortal(<ModalDialog ref={dialog} title={item ? "Sửa" : "Tạo mới"} className={css.dialog} onCloseRequest={close} onCancel={(event) => {
    event.preventDefault();
    if (!dialog.current?.querySelector('[role="listbox"],[role="dialog"]')) close();
  }}>
    {/* Opened from inside a request form too, so the submit stops here. */}
    <form onSubmit={(event) => { event.preventDefault(); event.stopPropagation(); save(); }}>
      <div className={css.fields}>
        {reason ? <>
          <div className={css.topRow}>{name(draft)}{status(draft)}</div>
          <div className={reason === "trip" ? css.scopeRow : css.thirds}>
            <FormField className={css.field} label={<FieldLabel text="Tối đa" hint={reasons[reason].maximum} />}>
              <FormInput type="number" min={1} max={999999} step={1} aria-label="Tối đa" placeholder="Không giới hạn" value={draft.maximum ?? ""} disabled={saving}
                onChange={(event) => set({ maximum: event.target.value ? Number(event.target.value) : null })} />
            </FormField>
            <Choice label="Đơn vị" required={reason === "trip"} value={draft.period!} options={[...reasons[reason].periods]} disabled={saving} onChange={(value) => set({ period: value as CatalogPeriod })} />
            {reason === "checkin" && <Choice label="Phạt tiền" value={answer(draft.fined)} options={yesNo} disabled={saving} onChange={(value) => set({ fined: value === "yes" })} />}
          </div>
          {reason === "trip" && <div className={css.scopeRow}>
            <Choice label="Yêu cầu chốt" required hint={punchHint} value={answer(draft.requiredPunches)} options={yesNo} disabled={saving} onChange={(value) => set({ requiredPunches: value === "yes" })} />
            <Choice label="Không tính công ngày không có phân ca" required hint={unassignedHint} value={answer(draft.skipUnassigned)} options={yesNo} disabled={saving} onChange={(value) => set({ skipUnassigned: value === "yes" })} />
          </div>}
          <div className={css.scopeRow}>
            {scope("departmentIds", "Phòng ban áp dụng", "Nếu không chọn phòng ban thì sẽ áp dụng toàn bộ", "Chọn phòng ban", targets?.departments)}
            {scope("positionIds", "Vị trí áp dụng", "Nếu không chọn vị trí thì sẽ áp dụng toàn bộ", "Chọn vị trí", targets?.positions)}
          </div>
          {scope("accountIds", "Người áp dụng", "Người trong danh sách luôn được dùng lý do này, kể cả khi không thuộc phòng ban/vị trí áp dụng", "Chọn người dùng", targets?.accounts)}
          {scope("contractTypeIds", "Loại hợp đồng áp dụng", "Nếu không chọn loại hợp đồng thì sẽ áp dụng toàn bộ", "Chọn loại hợp đồng", targets?.contractTypes)}
          <div className={css.notes}><span>Mô tả</span><RichNoteField label="Nhập mô tả" value={draft.description ?? ""} onChange={(description) => set({ description })} maxLength={20000} disabled={saving} /></div>
        </> : <>
          {rows.map((row, index) => <div className={`${css.itemRow} ${kind === "fee" ? css.priced : ""}`} key={row.key}>
            {name(row)}{status(row)}
            {kind === "fee" && <FormField className={css.field} label="Phí công tác"><FormInput type="number" min={0} max={10_000_000_000} step={1} aria-label="Phí công tác" placeholder="Phí công tác" value={row.amount ?? ""} disabled={saving}
              onChange={(event) => set({ amount: event.target.value === "" ? null : Number(event.target.value) }, row.key)} /></FormField>}
            {!item && <button type="button" className="icon-button" aria-label={`Xóa dòng ${index + 1}`} disabled={saving || rows.length === 1} onClick={() => setRows((current) => current.filter(({ key }) => key !== row.key))}><X size={16} /></button>}
          </div>)}
          {!item && <button type="button" className={css.addBreak} aria-label="Thêm dòng" disabled={saving || rows.length >= 50} onClick={() => setRows((current) =>
            [...current, { key: Math.max(...current.map(({ key }) => key)) + 1, name: "", active: true, ...(kind === "fee" ? { amount: null } : {}) }])}><Plus size={14} /></button>}
        </>}
        {error && <p className={css.error} role="alert">{error}</p>}
      </div>
      <footer className="account-dialog-actions">
        <button type="button" className="secondary-button" onClick={close} disabled={saving}>HỦY BỎ</button>
        <button className="primary-button" disabled={saving || (draft.description?.length ?? 0) > 20000}>{saving ? "ĐANG LƯU…" : "CẬP NHẬT"}</button>
      </footer>
    </form>
  </ModalDialog>, document.body);
}
