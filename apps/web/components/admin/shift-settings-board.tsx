"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ModalDialog, StateBlock } from "@/components/ui/primitives";
import { archiveShiftAction, deleteShiftAction, restoreShiftAction, saveShiftAction, type ShiftActionResult } from "@/lib/shift-actions";
import { minuteToTime, type AttendancePolicy, type ShiftRecord, type ShiftSettingsData } from "@/lib/shift-format";
import { Plus } from "@/lib/icons";
import styles from "./shift-settings-board.module.css";

const LATE_MODE_LABELS = { full: "Tính toàn bộ phút", excess: "Chỉ tính phần vượt ngưỡng" } as const;
const MISSING_LABELS = { pending: "0 công, chờ giải trình", half: "Nửa công", scheduled: "Lấy giờ chuẩn của ca" } as const;

type Target = { id: string; name: string };

// AT-29: ticked groups the detected shift applies to; none ticked means everyone.
function TargetList({ name, label, note = "không chọn = tất cả", options, selected }: { name: string; label: string; note?: string; options: Target[]; selected: string[] }) {
  return (
    <fieldset className="recalc-departments shift-targets">
      <legend>
        {label} <small>({note})</small>
      </legend>
      <div>
        {options.map((option) => (
          <label key={option.id}>
            <input defaultChecked={selected.includes(option.id)} name={name} type="checkbox" value={option.id} />
            {option.name}
          </label>
        ))}
        {options.length === 0 ? <span className="shift-tag is-muted">Chưa có dữ liệu</span> : null}
      </div>
    </fieldset>
  );
}

function ShiftDialog({
  onClose,
  policy,
  shift,
  departments,
  positions,
  locations
}: {
  onClose: () => void;
  policy: AttendancePolicy;
  shift: ShiftRecord | null;
  departments: Target[];
  positions: Target[];
  locations: Array<Target & { kind: "gps" | "wifi" }>;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [state, formAction, isPending] = useActionState(saveShiftAction, null);
  const [type, setType] = useState(shift?.type ?? "fixed");

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    if (state?.ok) {
      router.refresh();
      onClose();
    }
  }, [onClose, router, state]);

  return (
    <ModalDialog className="shift-dialog" ref={dialogRef} title={shift ? `Sửa ca ${shift.code}` : "Tạo ca làm việc"} onCloseRequest={onClose} onCancel={onClose}>
      <form className="account-dialog-form" action={formAction}>
        <input name="shiftId" type="hidden" value={shift?.id ?? ""} />
        <div className="shift-dialog-grid">
          <label className="account-dialog-field">
            <span>Mã ca *</span>
            <input defaultValue={shift?.code} maxLength={12} name="code" placeholder="VD: HC, CD, C1" required />
          </label>
          <label className="account-dialog-field">
            <span>Tên ca *</span>
            <input defaultValue={shift?.name} minLength={2} name="name" placeholder="VD: Ca đêm" required />
          </label>
          <label className="account-dialog-field">
            <span>Loại ca</span>
            <select name="type" value={type} onChange={(event) => setType(event.target.value as typeof type)}>
              <option value="fixed">Cố định (giờ vào/ra cố định)</option>
              <option value="flexible">Linh hoạt (đủ số giờ trong khung)</option>
            </select>
          </label>
          <label className="account-dialog-field">
            <span>Màu trên lịch</span>
            <input defaultValue={shift?.color ?? "#2563eb"} name="color" type="color" />
          </label>
          <label className="account-dialog-field">
            <span>{type === "flexible" ? "Khung từ *" : "Giờ vào *"}</span>
            <input defaultValue={minuteToTime(shift?.startMinute ?? 480)} name="start" required type="time" />
          </label>
          <label className="account-dialog-field">
            <span>{type === "flexible" ? "Khung đến *" : "Giờ ra *"} (nhỏ hơn giờ vào = qua đêm)</span>
            <input defaultValue={minuteToTime(shift?.endMinute ?? 1020)} name="end" required type="time" />
          </label>
          <label className="account-dialog-field">
            <span>Nghỉ giữa ca từ</span>
            <input defaultValue={minuteToTime(shift?.breakStartMinute)} name="breakStart" type="time" />
          </label>
          <label className="account-dialog-field">
            <span>Nghỉ giữa ca đến</span>
            <input defaultValue={minuteToTime(shift?.breakEndMinute)} name="breakEnd" type="time" />
          </label>
          {type === "flexible" ? (
            <label className="account-dialog-field">
              <span>Số giờ cần làm *</span>
              <input defaultValue={shift?.type === "flexible" ? shift.requiredMinutes / 60 : 8} min="0.5" name="requiredHours" step="0.5" type="number" />
            </label>
          ) : null}
          <label className="account-dialog-field">
            <span>Số công khi đủ giờ</span>
            <input defaultValue={shift?.workUnits ?? 1} max="3" min="0.25" name="workUnits" step="0.25" type="number" />
          </label>
        </div>

        <details className="shift-dialog-overrides" open={Boolean(shift && (shift.lateGraceMinutes !== null || shift.earlyGraceMinutes !== null || shift.lateCountMode || shift.missingPunchMode))}>
          <summary>Quy tắc riêng của ca (để trống = theo chính sách chung)</summary>
          <div className="shift-dialog-grid">
            <label className="account-dialog-field">
              <span>Cho phép đi muộn (phút) — chung: {policy.lateGraceMinutes}</span>
              <input defaultValue={shift?.lateGraceMinutes ?? ""} max="120" min="0" name="lateGraceMinutes" type="number" />
            </label>
            <label className="account-dialog-field">
              <span>Cho phép về sớm (phút) — chung: {policy.earlyGraceMinutes}</span>
              <input defaultValue={shift?.earlyGraceMinutes ?? ""} max="120" min="0" name="earlyGraceMinutes" type="number" />
            </label>
            <label className="account-dialog-field">
              <span>Muộn/sớm vượt ngưỡng</span>
              <select defaultValue={shift?.lateCountMode ?? ""} name="lateCountMode">
                <option value="">Theo chính sách ({LATE_MODE_LABELS[policy.lateCountMode]})</option>
                <option value="full">{LATE_MODE_LABELS.full}</option>
                <option value="excess">{LATE_MODE_LABELS.excess}</option>
              </select>
            </label>
            <label className="account-dialog-field">
              <span>Quên chấm vào/ra</span>
              <select defaultValue={shift?.missingPunchMode ?? ""} name="missingPunchMode">
                <option value="">Theo chính sách ({MISSING_LABELS[policy.missingPunchMode]})</option>
                <option value="pending">{MISSING_LABELS.pending}</option>
                <option value="half">{MISSING_LABELS.half}</option>
                <option value="scheduled">{MISSING_LABELS.scheduled}</option>
              </select>
            </label>
          </div>
        </details>

        <details className="shift-dialog-overrides" open={Boolean(shift?.autoAttendance)}>
          <summary>Chấm công tự động</summary>
          <label className="shift-auto-toggle">
            <input type="checkbox" name="autoAttendance" defaultChecked={shift?.autoAttendance ?? false} />
            <span><strong>Tự động tính công ca này</strong><small>Sau khi ca kết thúc, tính theo thời gian ca đã phân công; không tạo log máy chấm. Kỳ đã chốt không đổi.</small></span>
          </label>
        </details>

        <details className="shift-dialog-overrides" open={Boolean(shift?.autoDetect)}>
          <summary>Tự động nhận ca theo giờ chấm</summary>
          <label className="shift-auto-toggle">
            <input defaultChecked={shift?.autoDetect ?? false} name="autoDetect" type="checkbox" />
            <span>
              <strong>Tự động nhận biết theo phòng ban, vị trí</strong>
              <small>Ngày chưa được xếp ca, nếu giờ chấm khớp ca này hơn ca mặc định thì người thuộc nhóm dưới đây được tính theo ca này.</small>
            </span>
          </label>
          <div className="shift-dialog-grid">
            <TargetList label="Phòng ban áp dụng" name="applyDepartmentIds" options={departments} selected={shift?.applyDepartmentIds ?? []} />
            <TargetList label="Vị trí áp dụng" name="applyPositionIds" options={positions} selected={shift?.applyPositionIds ?? []} />
          </div>
        </details>

        <details className="shift-dialog-overrides" open={(shift?.locationIds.length ?? 0) > 0}>
          <summary>Địa điểm chấm công</summary>
          <p className="shift-dialog-note">Dùng khi Cài đặt → Chấm công bật &ldquo;Kiểm tra theo đối tượng áp dụng&rdquo;: người làm ca này chỉ chấm được ở các điểm được chọn.</p>
          <div className="shift-dialog-grid">
            <TargetList label="Vị trí định vị GPS" name="locationIds" note="không chọn = không nhận" options={locations.filter((item) => item.kind === "gps")} selected={shift?.locationIds ?? []} />
            <TargetList label="Địa chỉ chấm công Wifi" name="locationIds" note="không chọn = không nhận" options={locations.filter((item) => item.kind === "wifi")} selected={shift?.locationIds ?? []} />
          </div>
        </details>

        <label className="account-dialog-field">
          <span>Ghi chú</span>
          <input defaultValue={shift?.description ?? ""} maxLength={500} name="description" />
        </label>

        {state && !state.ok ? <p className="account-dialog-error" role="alert">{state.error}</p> : null}
        <div className="account-dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose}>HỦY BỎ</button>
          <button className="primary-button" disabled={isPending} type="submit">{isPending ? "ĐANG LƯU..." : "LƯU"}</button>
        </div>
      </form>
    </ModalDialog>
  );
}

// AT-05: shift catalogue. Shifts in use are archived rather than deleted.
export function ShiftSettingsBoard({ data }: { data: ShiftSettingsData }) {
  const router = useRouter();
  const [editing, setEditing] = useState<ShiftRecord | "new" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (data.source === "unavailable") {
    return (
      <StateBlock tone="error" title="Chưa kết nối được API chấm công">
        {data.error}
      </StateBlock>
    );
  }

  const run = (action: () => Promise<ShiftActionResult>) =>
    startTransition(async () => {
      setMessage(null);
      const result = await action();
      if (result.ok) router.refresh();
      else setMessage(result.error);
    });

  const remove = (shift: ShiftRecord) => {
    if (!window.confirm(`Xoá ca ${shift.code}? Ca đã dùng thì hãy lưu trữ.`)) return;
    run(() => deleteShiftAction(shift.id));
  };

  const clock = (minutes: number | null) => (minutes === null ? "--" : minuteToTime(minutes));
  const punchWindow = (minutes: number | null, fallback: number) => {
    const value = minutes ?? fallback;
    return value > 0 ? `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}` : "--";
  };

  return (
    <section className={styles.panel} aria-labelledby="shift-page-title">
      <header className={styles.header}>
        <h2 id="shift-page-title" className={styles.tab}>Ca làm việc</h2>
        <button className={styles.tool} type="button" onClick={() => setEditing("new")}>
          <Plus size={15} aria-hidden="true" />
          Tạo mới
        </button>
      </header>
      {message ? <p className="personnel-catalog-message is-error" role="alert">{message}</p> : null}

      <div className={styles.tableShell} tabIndex={0} aria-label="Bảng ca làm việc có thể cuộn ngang">
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col" className={styles.check}><span className={styles.box} aria-hidden="true" /></th>
              <th scope="col">Mã ca</th>
              <th scope="col">Tên ca</th>
              <th scope="col" className={styles.center}>Giờ vào</th>
              <th scope="col" className={styles.center}>Giờ ra</th>
              <th scope="col" className={styles.center}>Giờ nghỉ</th>
              <th scope="col" className={styles.center}>Kết thúc nghỉ</th>
              <th scope="col" className={styles.center}>Check in trước</th>
              <th scope="col" className={styles.center}>Check out sau</th>
              <th scope="col" className={styles.actionsHead}><span className="sr-only">Thao tác</span></th>
            </tr>
          </thead>
          <tbody>
            {data.shifts.map((shift) => {
              const isDefault = shift.usage.companyDefault || shift.usage.departmentDefaults > 0;
              return (
                <tr className={shift.status === "archived" ? styles.archived : undefined} key={shift.id}>
                  <td className={styles.check}><span className={styles.box} aria-hidden="true" /></td>
                  <td>{shift.code}</td>
                  <td>
                    <span className={styles.name}>{shift.name}</span>
                    {shift.usage.companyDefault ? <small className={styles.tag}>Mặc định công ty</small> : null}
                    {shift.usage.departmentDefaults > 0 ? <small className={styles.tag}>Mặc định {shift.usage.departmentDefaults} phòng ban</small> : null}
                    {shift.type === "flexible" ? <small className={styles.tag}>Linh hoạt</small> : null}
                    {shift.endMinute <= shift.startMinute ? <small className={styles.tag}>Qua đêm</small> : null}
                    {shift.status === "archived" ? <small className={styles.tag}>Đã lưu trữ</small> : null}
                    {shift.autoDetect ? <small className={styles.tag} title="Nhận ca theo giờ chấm ở ngày chưa xếp ca">Tự nhận ca</small> : null}
                  </td>
                  <td className={styles.center}>{minuteToTime(shift.startMinute)}</td>
                  <td className={styles.center}>{minuteToTime(shift.endMinute)}</td>
                  <td className={styles.center}>{clock(shift.breakStartMinute)}</td>
                  <td className={styles.center}>{clock(shift.breakEndMinute)}</td>
                  <td className={styles.center}>{punchWindow(shift.punchWindowBeforeMinutes, data.policy.punchWindowBeforeMinutes)}</td>
                  <td className={styles.center}>{punchWindow(shift.punchWindowAfterMinutes, data.policy.punchWindowAfterMinutes)}</td>
                  <td className={styles.actions}><div className={styles.actionBar}>
                    {shift.status === "active" ? (
                      <>
                        <button disabled={isPending} type="button" onClick={() => setEditing(shift)}>Sửa</button>
                        <button disabled={isPending || isDefault} title={isDefault ? "Đang là ca mặc định" : undefined} type="button" onClick={() => run(() => archiveShiftAction(shift.id))}>
                          Lưu trữ
                        </button>
                      </>
                    ) : (
                      <button disabled={isPending} type="button" onClick={() => run(() => restoreShiftAction(shift.id))}>Khôi phục</button>
                    )}
                    <button
                      disabled={isPending || isDefault || shift.usage.assignments > 0}
                      title={shift.usage.assignments > 0 ? "Ca đã được xếp cho nhân sự, hãy lưu trữ" : undefined}
                      type="button"
                      onClick={() => remove(shift)}
                    >
                      Xoá
                    </button>
                  </div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <footer className={styles.footer}>Hiển thị {data.shifts.length ? `1 - ${data.shifts.length}` : "0"} / {data.shifts.length} bản ghi</footer>

      {editing ? <ShiftDialog departments={data.departments} locations={data.locations} policy={data.policy} positions={data.positions} shift={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </section>
  );
}
