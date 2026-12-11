"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ModalDialog } from "@/components/ui/primitives";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { formatDay } from "@/lib/employee-records";
import { CaretDown, CurrencyDollar, Plus, X } from "@/lib/icons";
import { loadRoleSalariesAction, saveRoleSalariesAction } from "@/lib/salary-profile-actions";
import { SALARY_KIND_LABEL, formatMoney, parseMoney, type RoleSalaryData, type RoleSalaryInput, type RoleSalaryKind, type SalaryComponentKind } from "@/lib/salary-profiles";

// AT-54: 1Office "Cập nhật lương và phụ cấp lưu động": each row is a department + position, holding
// periods (from / to / note) with salary and allowance items. The whole set is saved at once.
// AT-49: the same editor for "Lương kiêm nhiệm", limited to the departments the employee holds concurrently.

const KIND_TEXT: Record<RoleSalaryKind, string> = { mobile: "lưu động", concurrent: "kiêm nhiệm" };

type LineDraft = { key: number; kind: SalaryComponentKind; componentId: string; amount: string };
type PeriodDraft = { key: number; effectiveFrom: string; effectiveTo: string; note: string; lines: LineDraft[] };
type GroupDraft = { key: number; departmentId: string; positionId: string; periods: PeriodDraft[] };

const KIND_OPTIONS = (Object.keys(SALARY_KIND_LABEL) as SalaryComponentKind[]).map((kind) => ({ value: kind, label: SALARY_KIND_LABEL[kind] }));
let counter = 1;
const nextKey = () => counter++;
const emptyLine = (): LineDraft => ({ key: nextKey(), kind: "salary", componentId: "", amount: "" });
const emptyPeriod = (): PeriodDraft => ({ key: nextKey(), effectiveFrom: "", effectiveTo: "", note: "", lines: [] });
const emptyGroup = (): GroupDraft => ({ key: nextKey(), departmentId: "", positionId: "", periods: [emptyPeriod()] });

function typing(value: string) {
  const amount = parseMoney(value);
  return amount === null ? value.replace(/[^\d.,\s]/g, "") : formatMoney(amount);
}

function draftsOf(data: RoleSalaryData): GroupDraft[] {
  const groups: GroupDraft[] = [];
  for (const item of data.items) {
    let group = groups.find((entry) => entry.departmentId === item.departmentId && entry.positionId === (item.positionId ?? ""));
    if (!group) groups.push(group = { key: nextKey(), departmentId: item.departmentId, positionId: item.positionId ?? "", periods: [] });
    group.periods.push({
      key: nextKey(), effectiveFrom: item.effectiveFrom, effectiveTo: item.effectiveTo ?? "", note: item.note ?? "",
      lines: item.lines.map((line) => ({ key: nextKey(), kind: line.kind, componentId: line.componentId, amount: formatMoney(line.amount) }))
    });
  }
  return groups.length ? groups : [emptyGroup()];
}

// Drafts → API items. A row left completely empty is dropped; anything half filled is an error.
function payloadOf(groups: GroupDraft[], kindText: string): { ok: true; items: RoleSalaryInput[] } | { ok: false; error: string } {
  const items: RoleSalaryInput[] = [];
  for (const [index, group] of groups.entries()) {
    const label = `Dòng lương ${kindText} ${index + 1}`;
    const periods = group.periods.filter((period) => period.effectiveFrom || period.effectiveTo || period.note.trim() || period.lines.some((line) => line.componentId || line.amount.trim()));
    if (!group.departmentId && !group.positionId && !periods.length) continue;
    if (!group.departmentId) return { ok: false, error: `${label}: chọn phòng ban.` };
    if (!periods.length) return { ok: false, error: `${label}: thêm ít nhất một giai đoạn lương.` };
    for (const period of periods) {
      if (!period.effectiveFrom) return { ok: false, error: `${label}: chọn Từ ngày.` };
      if (period.effectiveTo && period.effectiveTo < period.effectiveFrom) return { ok: false, error: `${label}: Đến ngày phải sau hoặc bằng Từ ngày.` };
      const lines = [];
      for (const line of period.lines.filter((entry) => entry.componentId || entry.amount.trim())) {
        if (!line.componentId) return { ok: false, error: `${label}: chọn khoản cho số tiền đã nhập.` };
        const amount = parseMoney(line.amount);
        if (amount === null) return { ok: false, error: `${label}: số tiền phải là số nguyên (đồng).` };
        lines.push({ componentId: line.componentId, amount });
      }
      if (!lines.length) return { ok: false, error: `${label}: mỗi giai đoạn cần ít nhất một khoản lương hoặc phụ cấp.` };
      items.push({ departmentId: group.departmentId, positionId: group.positionId || null, effectiveFrom: period.effectiveFrom, effectiveTo: period.effectiveTo || null, note: period.note.trim() || null, lines });
    }
  }
  return { ok: true, items };
}

export function RoleSalaryDialog({ employeeId, kind, onClose }: { employeeId: string; kind: RoleSalaryKind; onClose: () => void }) {
  const kindText = KIND_TEXT[kind];
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [data, setData] = useState<RoleSalaryData | null>(null);
  const [groups, setGroups] = useState<GroupDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    let live = true;
    void loadRoleSalariesAction(employeeId, kind).then((result) => {
      if (!live) return;
      if (!result.ok) return setError(result.error);
      setData(result.data);
      setGroups(draftsOf(result.data));
    });
    return () => {
      live = false;
      if (dialog?.open) dialog.close();
    };
  }, [employeeId, kind]);

  const noRole = kind === "concurrent" && data?.hasConcurrentRole === false;
  const canManage = (data?.permissions.canManage ?? false) && !noRole;
  const componentOptions = (kind: SalaryComponentKind) => (data?.options.components ?? [])
    .filter((component) => component.kind === kind)
    .map((component) => ({ value: component.id, label: component.name }));
  const departmentOptions = data?.options.departments.map((item) => ({ value: item.id, label: item.name })) ?? [];
  const positionOptions = data?.options.positions.map((item) => ({ value: item.id, label: item.name })) ?? [];

  const updateGroup = (groupKey: number, change: (group: GroupDraft) => GroupDraft) => setGroups((list) => list.map((group) => (group.key === groupKey ? change(group) : group)));
  const updatePeriod = (groupKey: number, periodKey: number, change: (period: PeriodDraft) => PeriodDraft) =>
    updateGroup(groupKey, (group) => ({ ...group, periods: group.periods.map((period) => (period.key === periodKey ? change(period) : period)) }));
  const updateLine = (groupKey: number, periodKey: number, lineKey: number, change: Partial<LineDraft>) =>
    updatePeriod(groupKey, periodKey, (period) => ({ ...period, lines: period.lines.map((line) => (line.key === lineKey ? { ...line, ...change } : line)) }));

  const save = () => {
    const payload = payloadOf(groups, kindText);
    if (!payload.ok) return setError(payload.error);
    setError(null);
    startSaving(async () => {
      const result = await saveRoleSalariesAction(employeeId, kind, payload.items);
      if (!result.ok) return setError(result.error);
      onClose();
    });
  };

  return (
    <ModalDialog className="salary-dialog role-salary-dialog" ref={dialogRef} title={canManage ? `Cập nhật lương và phụ cấp ${kindText}` : `Lương và phụ cấp ${kindText}`} onCancel={onClose} onCloseRequest={onClose}>
      <div className="account-dialog-form salary-dialog-form">
        {!data && !error ? <p className="salary-dialog-hint">Đang tải...</p> : null}
        {noRole ? <p className="salary-dialog-hint">Nhân sự không có kiêm nhiệm</p> : null}
        {data && !canManage && !noRole ? (
          data.items.length ? (
            <ul className="role-salary-list">
              {data.items.map((item) => (
                <li key={item.id}>
                  <strong>{item.departmentName}{item.positionName ? ` · ${item.positionName}` : ""}</strong>
                  <span>{formatDay(item.effectiveFrom)}{item.effectiveTo ? ` – ${formatDay(item.effectiveTo)}` : " trở đi"}</span>
                  {item.lines.map((line) => <span key={line.componentId}>{line.name}: {formatMoney(line.amount)}</span>)}
                  {item.note ? <small>{item.note}</small> : null}
                </li>
              ))}
            </ul>
          ) : <p className="salary-dialog-hint">Chưa cấu hình lương {kindText}.</p>
        ) : null}
        {data && canManage ? (
          <>
            <div className="role-salary-notice" role="note">
              <strong>Lưu ý khi xóa dòng Lương &amp; Phụ cấp</strong>
              <ul>
                {kind === "mobile" ? <li>Xóa một giai đoạn thì bảng lương không còn lấy giai đoạn đó; ngày không thuộc giai đoạn nào có lương lưu động = 0 (khi cài đặt chấm công tắt “Tự động lấy lương lưu động bằng lương chính”).</li> : <li>Xóa một giai đoạn thì bảng lương lọc theo phòng ban kiêm nhiệm không còn lấy giai đoạn đó (ngày không thuộc giai đoạn nào có lương = 0, khi bật cài đặt “Lương theo phòng ban kiêm nhiệm”).</li>}
                <li>Muốn ngừng áp dụng từ một ngày, nhập Đến ngày cho giai đoạn thay vì xóa, để giữ lịch sử.</li>
              </ul>
            </div>
            <div className="salary-editor role-salary-editor">
              {groups.map((group, groupIndex) => (
                <fieldset className="role-salary-group" key={group.key}>
                  <legend className="sr-only">Lương {kindText} {groupIndex + 1}</legend>
                  <div className="role-salary-target">
                    <FormSelect ariaLabel="Chọn phòng ban" defaultValue={group.departmentId || undefined} menuLabel="Phòng ban" options={departmentOptions} placeholder="Chọn phòng ban" onValueChange={(value) => updateGroup(group.key, (item) => ({ ...item, departmentId: value }))} />
                    <FormSelect ariaLabel="Chọn vị trí" defaultValue={group.positionId || undefined} menuLabel="Vị trí" options={positionOptions} placeholder="Chọn vị trí" onValueChange={(value) => updateGroup(group.key, (item) => ({ ...item, positionId: value }))} />
                    <button className="salary-editor-remove" type="button" aria-label={`Xóa lương ${kindText} ${groupIndex + 1}`} title={`Xóa dòng lương ${kindText}`} onClick={() => setGroups((list) => list.filter((item) => item.key !== group.key))}>
                      <X size={18} weight="duotone" aria-hidden="true" />
                    </button>
                  </div>
                  {group.periods.map((period, periodIndex) => (
                    <div className="role-salary-period" key={period.key} role="group" aria-label={`Giai đoạn ${periodIndex + 1}`}>
                      <div className="role-salary-period-head">
                        <label className="salary-editor-field">
                          <span>Từ ngày <b>*</b></span>
                          <FormDatePicker defaultValue={period.effectiveFrom} placeholder="dd/mm/yyyy" onValueChange={(value) => updatePeriod(group.key, period.key, (item) => ({ ...item, effectiveFrom: value }))} />
                        </label>
                        <label className="salary-editor-field">
                          <span>Đến ngày</span>
                          <FormDatePicker defaultValue={period.effectiveTo} placeholder="dd/mm/yyyy" onValueChange={(value) => updatePeriod(group.key, period.key, (item) => ({ ...item, effectiveTo: value }))} />
                        </label>
                        <label className="salary-editor-field salary-editor-field--note">
                          <span>Ghi chú</span>
                          <input placeholder="Viết ghi chú" value={period.note} maxLength={1000} onChange={(event) => updatePeriod(group.key, period.key, (item) => ({ ...item, note: event.target.value }))} />
                        </label>
                        <button className="salary-editor-remove" type="button" aria-label={`Xóa giai đoạn ${periodIndex + 1}`} title="Xóa giai đoạn" onClick={() => updateGroup(group.key, (item) => ({ ...item, periods: item.periods.filter((entry) => entry.key !== period.key) }))}>
                          <X size={18} weight="duotone" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="salary-editor-lines">
                        {period.lines.length ? (
                          <div className="salary-editor-line salary-editor-line--labels" aria-hidden="true">
                            <span>Lương và phụ cấp</span>
                            <span>Số tiền</span>
                          </div>
                        ) : null}
                        {period.lines.map((line, lineIndex) => (
                          <div className="salary-editor-line" key={line.key} role="group" aria-label={`Khoản ${lineIndex + 1}`}>
                            <div className="salary-editor-pick">
                              <FormSelect ariaLabel="Chọn lương hoặc phụ cấp" defaultValue={line.kind} menuLabel="Lương và phụ cấp" options={KIND_OPTIONS} placeholder="Loại" onValueChange={(value) => updateLine(group.key, period.key, line.key, { kind: value as SalaryComponentKind, componentId: "" })} />
                              <FormSelect key={`${line.key}-${line.kind}`} ariaLabel={line.kind === "salary" ? "Chọn hình thức lương" : "Chọn loại phụ cấp"} defaultValue={line.componentId || undefined} menuLabel={line.kind === "salary" ? "Hình thức" : "Loại phụ cấp"} options={componentOptions(line.kind)} placeholder={line.kind === "salary" ? "Chọn hình thức" : "Chọn phụ cấp"} onValueChange={(value) => updateLine(group.key, period.key, line.key, { componentId: value })} />
                            </div>
                            <input aria-label="Số tiền" className="salary-editor-amount" inputMode="numeric" placeholder="Nhập lương" value={line.amount} onChange={(event) => updateLine(group.key, period.key, line.key, { amount: typing(event.target.value) })} />
                            <button className="salary-editor-remove" type="button" aria-label={`Xóa khoản ${lineIndex + 1}`} title="Xóa khoản" onClick={() => updatePeriod(group.key, period.key, (item) => ({ ...item, lines: item.lines.filter((entry) => entry.key !== line.key) }))}>
                              <X size={18} weight="duotone" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                        <button className="personnel-create-add-row" type="button" aria-label="Thêm khoản lương hoặc phụ cấp" title="Thêm khoản lương hoặc phụ cấp" onClick={() => updatePeriod(group.key, period.key, (item) => ({ ...item, lines: [...item.lines, emptyLine()] }))}>
                          <Plus size={17} weight="duotone" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <button className="role-salary-add" type="button" onClick={() => updateGroup(group.key, (item) => ({ ...item, periods: [...item.periods, emptyPeriod()] }))}>
                    <Plus size={14} weight="duotone" aria-hidden="true" />
                    Thêm điều chỉnh lương
                  </button>
                </fieldset>
              ))}
              <button className="role-salary-add" type="button" onClick={() => setGroups((list) => [...list, emptyGroup()])}>
                <Plus size={14} weight="duotone" aria-hidden="true" />
                Thêm lương {kindText}
              </button>
            </div>
          </>
        ) : null}
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose}>{canManage ? "HỦY BỎ" : "ĐÓNG"}</button>
          {canManage ? <button className="primary-button" disabled={isSaving} type="button" onClick={save}>{isSaving ? "ĐANG LƯU..." : "CẬP NHẬT"}</button> : null}
        </div>
      </div>
    </ModalDialog>
  );
}

export const OPEN_SALARY_HISTORY_EVENT = "helios:open-salary-history";

// AT-54: the profile header's "Lương" button, a menu like 1Office: Lương chính (the salary history tab),
// Lương kiêm nhiệm (AT-49) and Lương lưu động.
export function ProfileSalaryMenu({ employeeId }: { employeeId: string }) {
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<RoleSalaryKind | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div className="profile-salary-menu" ref={menuRef}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <CurrencyDollar size={15} weight="duotone" aria-hidden="true" />
        Lương
        <CaretDown size={12} weight="duotone" aria-hidden="true" />
      </button>
      {open ? (
        <div className="profile-salary-menu-list" role="menu">
          <Link role="menuitem" href={`/user?customMenu=employee-profile&employeeId=${encodeURIComponent(employeeId)}&tab=work`} onClick={() => { setOpen(false); window.setTimeout(() => window.dispatchEvent(new Event(OPEN_SALARY_HISTORY_EVENT)), 300); }}>Lương chính</Link>
          <button role="menuitem" type="button" onClick={() => { setOpen(false); setDialog("concurrent"); }}>Lương kiêm nhiệm</button>
          <button role="menuitem" type="button" onClick={() => { setOpen(false); setDialog("mobile"); }}>Lương lưu động</button>
        </div>
      ) : null}
      {dialog ? <RoleSalaryDialog key={dialog} employeeId={employeeId} kind={dialog} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}
