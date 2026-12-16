"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSwitch } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import { Plus } from "@/lib/icons";
import { createDeviceAction, updateDeviceAction, type DevicePayload } from "@/lib/attendance-device-actions";
import type { AttendanceDeviceRecord } from "@/lib/attendance-device-api";
import { MACHINE_TYPES, PUNCH_MODES } from "@/lib/attendance-device-format";
import { MachineSelect } from "./attendance-machine-select";
import { AttendanceValidation } from "./attendance-validation";
import styles from "./attendance-machines.module.css";

type EditorProps = { device?: AttendanceDeviceRecord; workplaces?: Array<{ id: string; name: string }>; modal?: boolean; onClose?: () => void; onDone?: () => void };
type ConnectorKey = keyof NonNullable<DevicePayload["connector"]>;
const PROVIDER_FIELDS: Record<string, Array<{key: ConnectorKey; label: string; placeholder?: string; password?: boolean}>> = {
  hanet: [{key:"clientId",label:"ID Khách hàng"},{key:"clientSecret",label:"ID bảo mật"},{key:"token",label:"Mã token"}],
  hanet_on_premise: [{key:"apiUrl",label:"API URL",placeholder:"http://192.168.1.10/rest/api"},{key:"token",label:"Mã token"}],
  dahahi: [{key:"domain",label:"Tên miền",placeholder:"Được cung cấp bởi nhà cung cấp"},{key:"appKey",label:"App key",placeholder:"App key được gửi kèm theo tài liệu"},{key:"secretKey",label:"Secret key",placeholder:"Được lấy từ web của nhà cung cấp"}],
  sunbeam: [{key:"username",label:"User"},{key:"password",label:"Password",password:true},{key:"apiUrl",label:"API URL",placeholder:"http://192.168.1.110:8080"}]
};
export function AttendanceDeviceEditor({ device, modal = false, onClose, onDone }: EditorProps) {
  const router = useRouter();
  const [form, setForm] = useState<DevicePayload>({ deviceId: device?.deviceId ?? "", deviceName: device?.deviceName ?? "", storeCode: device?.storeCode ?? "", workplaceId: device?.workplaceId ?? "", note: device?.note ?? "", machineType: device?.machineType ?? (device ? "" : "hanet"), locationName: device?.locationName ?? device?.workplace?.name ?? "", ipAddress: device?.ipAddress ?? "", syncFromDate: device?.syncFromDate?.slice(0, 10) ?? "", allowedPunches: device?.allowedPunches ?? "both", status: device?.status ?? "inactive", scanInterval: device?.scanInterval ?? 10, scanPageSize: device?.scanPageSize ?? (device?.machineType === "sunbeam" || device?.machineType === "dahahi" ? 100 : 300), connector: { clientId: device?.connector?.clientId ?? "", apiUrl: device?.connector?.apiUrl ?? "", domain: device?.connector?.domain ?? "", username: device?.connector?.username ?? "" } });
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const change = <K extends keyof DevicePayload>(key: K, value: DevicePayload[K]) => setForm(prev => ({ ...prev, [key]: value }));
  const providerFields = PROVIDER_FIELDS[form.machineType ?? ""];
  const [attempted,setAttempted]=useState(false);
  const [notice,setNotice]=useState<string[]>([]);
  const requiredFields: [string,unknown][]=[
    ["Loại máy",form.machineType],["Tải từ ngày",form.syncFromDate],["Mã máy",form.deviceId?.trim()],
    ["Tên địa điểm",form.locationName?.trim()],["Mã địa điểm",form.storeCode.trim()],["Cho phép",form.allowedPunches],
  ];
  if(providerFields){
    for(const f of providerFields){
      const stored=device?.machineType===form.machineType && device?.connector?.configuredSecrets.includes(f.key);
      requiredFields.push([f.label,stored||form.connector?.[f.key]?.trim()]);
    }
    requiredFields.push(["Thời gian quét lại",form.scanInterval],["Số lượng bản ghi",form.scanPageSize]);
  }
  const missing=requiredFields.filter(([,value])=>!value).map(([label])=>label);
  const feedback=(label:string)=>attempted&&missing.includes(label)?<small className={styles.invalid}>{label} chưa nhập</small>:null;
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    setAttempted(true);
    if(missing.length){setNotice(missing.map(label=>label+" chưa nhập"));return;}
    setBusy(true);
    const payload = { ...form, connector: providerFields ? form.connector : undefined, scanInterval: providerFields ? form.scanInterval : undefined, scanPageSize: providerFields ? form.scanPageSize : undefined };
    const result = device ? await updateDeviceAction(device.id, payload) : await createDeviceAction(payload);
    setBusy(false);
    if (!result.ok) { setError(result.error); setNotice([result.error]); return; }
    if (onDone) onDone(); else { router.push("/user/attendance/devices"); router.refresh(); }
  };
  const input = (key: "deviceId" | "storeCode" | "locationName" | "ipAddress", title: string, required = false, maxLength = 160) => <label className={`${styles.field} ${key === "ipAddress" ? styles.placeholderField : ""}`}><span>{title}{required ? <b> *</b> : null}</span><input aria-label={title} placeholder={key === "ipAddress" ? "192.168.0.1" : title} required={required||key==="locationName"} aria-invalid={attempted&&missing.includes(title)} maxLength={maxLength} value={form[key] ?? ""} disabled={busy} onChange={e => change(key, e.target.value)} />{feedback(title)}</label>;
  return <form className={`${styles.editor} ${modal ? styles.modalEditor : styles.pageEditor}`} noValidate onSubmit={submit} autoComplete="off">
    {notice.length>0&&<AttendanceValidation messages={notice} onDismiss={()=>setNotice([])}/>}
    <div className={styles.formFields}>
      <div className={styles.field}><span>Loại máy <b>*</b></span><MachineSelect label="Loại máy" value={form.machineType} options={MACHINE_TYPES} required disabled={busy} onChange={value => setForm(prev => ({ ...prev, machineType:value, scanPageSize:["sunbeam","dahahi"].includes(value) ? 100 : 300, connector: value === device?.machineType ? {clientId:device?.connector?.clientId ?? "",apiUrl:device?.connector?.apiUrl ?? "",domain:device?.connector?.domain ?? "",username:device?.connector?.username ?? ""} : {} }))} /></div>
      <FormSwitch label="Hoạt động" checked={form.status === "active"} onChange={e => change("status", e.target.checked ? "active" : "inactive")} disabled={busy} />
      <div className={styles.field}><span>Cho phép</span><MachineSelect label="Cho phép" value={form.allowedPunches} options={PUNCH_MODES.map(o => ({...o,label:o.value === "both" ? "Checkin/checkout" : o.label}))} disabled={busy} onChange={value => change("allowedPunches", value as "both" | "in" | "out")} /></div>
      <div className={styles.locationPair}>{input("locationName", "Tên địa điểm")}{input("storeCode", "Mã địa điểm", true, 32)}</div>
      {providerFields ? <div className={styles.providerFields}>{providerFields.map(f => {
        const stored = device?.machineType === form.machineType && device?.connector?.configuredSecrets.includes(f.key);
        const value = form.connector?.[f.key] ?? "";
        return <label className={`${styles.field} ${stored && !value ? styles.configuredField : ""} ${f.placeholder ? styles.placeholderField : ""}`} key={f.key}><span>{f.label}<b> *</b></span><input aria-label={f.label} type={f.password ? "password" : "text"} autoComplete={f.password ? "new-password" : "off"} placeholder={stored ? "••••••••" : f.placeholder ?? f.label} aria-invalid={attempted&&missing.includes(f.label)} required={!stored} maxLength={f.key === "token" ? 4000 : 2000} disabled={busy} value={value} onChange={e => change("connector", {...form.connector,[f.key]:e.target.value})} />{feedback(f.label)}</label>;
      })}</div> : input("ipAddress", "IP/Domain máy chấm công", false, 255)}
      <div className={styles.pair}>{input("deviceId", "Mã máy", true, 100)}<div className={styles.field}><span>Tải từ ngày <b>*</b></span><FormDatePicker floating ariaLabel="Tải từ ngày" placeholder="Tải từ ngày" required value={form.syncFromDate} onValueChange={value => change("syncFromDate", value)} disabled={busy} />{feedback("Tải từ ngày")}</div></div>
      {providerFields ? <div className={styles.pollPair}><div className={styles.field}><span>Thời gian quét lại (phút) <b>*</b></span><MachineSelect label="Thời gian quét lại (phút)" value={String(form.scanInterval ?? "")} options={[10,15,20].map(n=>({value:String(n),label:String(n)}))} onChange={value=>change("scanInterval",value ? Number(value) : undefined)} required disabled={busy} /></div><div className={styles.field}><span>Số lượng bản ghi quét trên 1 trang <b>*</b></span><MachineSelect label="Số lượng bản ghi quét trên 1 trang" value={String(form.scanPageSize ?? "")} options={(["sunbeam","dahahi"].includes(form.machineType ?? "") ? [20,40,60,80,100] : [300,400,500]).map(n=>({value:String(n),label:`${n} bản ghi`}))} onChange={value=>change("scanPageSize",value ? Number(value) : undefined)} required disabled={busy} /></div></div> : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
    </div>
    <footer className={styles.editorFooter}><button className="primary-button" disabled={busy} type="submit">{busy ? "ĐANG XỬ LÝ..." : "CẬP NHẬT"}</button><button className="secondary-button" type="button" disabled={busy} onClick={onClose ?? (() => router.back())}>HỦY BỎ</button></footer>
  </form>;
}
export function AttendanceDeviceEditorDialog(props: Omit<EditorProps, "modal"> & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <ModalDialog ref={dialog} className={styles.editorDialog} title={props.device ? "Sửa máy chấm công" : "Thêm mới máy chấm công"} onCloseRequest={props.onClose} onCancel={props.onClose}><AttendanceDeviceEditor {...props} modal /></ModalDialog>;
}
export function AttendanceMachineCreateButton() {
  const [open,setOpen]=useState(false); const router=useRouter();
  return <><button type="button" className={styles.createButton} aria-label="Thêm mới máy chấm công" onClick={()=>setOpen(true)}><Plus size={17}/></button>{open ? <AttendanceDeviceEditorDialog onClose={()=>setOpen(false)} onDone={()=>{setOpen(false);router.refresh();}}/> : null}</>;
}
