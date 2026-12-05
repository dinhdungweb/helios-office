"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect, FormSwitch } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import { createDeviceAction, updateDeviceAction, type DevicePayload } from "@/lib/attendance-device-actions";
import type { AttendanceDeviceRecord } from "@/lib/attendance-device-api";
import { MACHINE_TYPES, PUNCH_MODES } from "@/lib/attendance-device-format";
import styles from "./attendance-machines.module.css";

type EditorProps = { device?: AttendanceDeviceRecord; workplaces: Array<{ id: string; name: string }>; modal?: boolean; onClose?: () => void; onDone?: () => void };
export function AttendanceDeviceEditor({ device, workplaces, modal = false, onClose, onDone }: EditorProps) {
  const router = useRouter();
  const [form, setForm] = useState<DevicePayload>({ deviceId: device?.deviceId ?? "", deviceName: device?.deviceName ?? "", storeCode: device?.storeCode ?? "", workplaceId: device?.workplaceId ?? "", note: device?.note ?? "", machineType: device?.machineType ?? (device ? "other" : "zk"), locationName: device?.locationName ?? device?.workplace?.name ?? "", ipAddress: device?.ipAddress ?? "", syncFromDate: device?.syncFromDate?.slice(0, 10) ?? "", allowedPunches: device?.allowedPunches ?? "both", status: device?.status ?? "inactive" });
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const change = <K extends keyof DevicePayload>(key: K, value: DevicePayload[K]) => setForm(prev => ({ ...prev, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    if (!form.machineType || !form.storeCode.trim() || !form.deviceId?.trim() || !form.syncFromDate) { setError("Nhập các trường bắt buộc: loại máy, mã địa điểm, mã máy và tải từ ngày."); return; }
    setBusy(true);
    const result = device ? await updateDeviceAction(device.id, form) : await createDeviceAction(form);
    setBusy(false);
    if (!result.ok) { setError(result.error); return; }
    if (onDone) onDone(); else { router.push("/user/attendance/devices"); router.refresh(); }
  };
  const input = (key: "deviceId" | "deviceName" | "storeCode" | "locationName" | "ipAddress" | "note", title: string, required = false, maxLength = 160) => <label className={styles.field}><span>{title}{required ? <b> *</b> : null}</span><input aria-label={title} placeholder={title} required={required} maxLength={maxLength} value={form[key] ?? ""} disabled={busy || (key === "deviceId" && !!device)} onChange={e => change(key, e.target.value)} /></label>;
  const unsupported = !["zk", "ronald_jack", "other"].includes(form.machineType ?? "");
  return <form className={`${styles.editor} ${modal ? styles.modalEditor : styles.pageEditor}`} onSubmit={submit}>
    <div className={styles.formFields}>
      <label className={styles.field}><span>Loại máy <b>*</b></span><FormSelect floating ariaLabel="Loại máy" menuLabel="Chọn loại máy" placeholder="Chọn loại máy" options={MACHINE_TYPES} value={form.machineType} onValueChange={value => change("machineType", value)} disabled={busy} /></label>
      <FormSwitch label="Hoạt động" checked={form.status === "active"} onChange={e => change("status", e.target.checked ? "active" : "inactive")} disabled={busy} />
      <label className={styles.field}><span>Cho phép</span><FormSelect floating ariaLabel="Cho phép" menuLabel="Chiều chấm công" placeholder="Chọn" options={PUNCH_MODES} value={form.allowedPunches} onValueChange={value => change("allowedPunches", value as "both" | "in" | "out")} disabled={busy} /></label>
      <div className={styles.locationPair}>{input("locationName", "Tên địa điểm")}{input("storeCode", "Mã địa điểm", true, 32)}</div>
      {input("ipAddress", "IP/Domain máy chấm công", false, 255)}
      <div className={styles.pair}>{input("deviceId", "Mã máy", true, 100)}<label className={styles.field}><span>Tải từ ngày <b>*</b></span><FormDatePicker floating ariaLabel="Tải từ ngày" placeholder="Tải từ ngày" required value={form.syncFromDate} onValueChange={value => change("syncFromDate", value)} disabled={busy} /></label></div>
      {unsupported ? <p className={styles.help}>Loại máy được lưu để quản lý và tiếp nhận log qua API. Kết nối trực tiếp tới hãng này cần bổ sung adapter; ứng dụng đồng bộ hiện đọc máy ZK/Ronald Jack.</p> : null}
      <details className={styles.extra}><summary>Thông tin khác</summary><div>{input("deviceName", "Tên hiển thị", false, 120)}<label className={styles.field}><span>Địa điểm làm việc</span><FormSelect floating ariaLabel="Địa điểm làm việc" menuLabel="Chọn địa điểm làm việc" placeholder="Chưa gán" options={[{ value: "", label: "Chưa gán" }, ...workplaces.map(w => ({ value: w.id, label: w.name }))]} value={form.workplaceId} onValueChange={value => change("workplaceId", value)} disabled={busy} /></label><label className={styles.field}><span>Ghi chú</span><textarea aria-label="Ghi chú" value={form.note} maxLength={500} disabled={busy} onChange={e => change("note", e.target.value)} /></label></div></details>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
    </div>
    <footer className={styles.editorFooter}><button className="primary-button" disabled={busy} type="submit">{busy ? "ĐANG XỬ LÝ..." : "CẬP NHẬT"}</button><button className="secondary-button" type="button" disabled={busy} onClick={onClose ?? (() => router.back())}>HỦY BỎ</button></footer>
  </form>;
}
export function AttendanceDeviceEditorDialog(props: Omit<EditorProps, "modal"> & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <ModalDialog ref={dialog} className={styles.editorDialog} title="Sửa máy chấm công" onCloseRequest={props.onClose} onCancel={props.onClose}><AttendanceDeviceEditor {...props} modal /></ModalDialog>;
}
