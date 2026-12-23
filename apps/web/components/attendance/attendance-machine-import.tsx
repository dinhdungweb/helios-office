"use client";
import { useImportFileNotice } from "@/components/attendance/import-file-notice";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CaretDown, Plus, UploadSimple, X } from "@/lib/icons";
import { MachineSelect } from "./attendance-machine-select";
import { DEVICE_IMPORT_FIELDS, DEFAULT_DEVICE_IMPORT_MAPPING, excelColumn, type DeviceImportMapping } from "@/lib/attendance-device-import-format";
import {startDeviceImportAction} from "@/lib/import-upload";
import { deviceImportTemplateAction } from "@/lib/attendance-device-import-actions";
import { commitImportAction, getImportAction, type ImportJobView } from "@/lib/import-export-actions";
import styles from "./attendance-machines.module.css";

export function AttendanceMachineImport() {
  const missingFile = useImportFileNotice();
  const router = useRouter(); const [mapping,setMapping] = useState<DeviceImportMapping[]>(DEFAULT_DEVICE_IMPORT_MAPPING);
  const [file,setFile] = useState(""); const [expanded,setExpanded] = useState(true); const [busy,setBusy] = useState(false);
  const [from,setFrom] = useState("2"); const [to,setTo] = useState(""); const [error,setError] = useState(""); const [issues,setIssues] = useState<ImportJobView["errors"]>([]);
  const active = useRef(true); useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  const change = (index:number,key:keyof DeviceImportMapping,value:string) => setMapping(prev=>prev.map((m,i)=>i===index?{...m,[key]:value}:m));
  const template = async()=>{setError("");const result=await deviceImportTemplateAction();if(!result.ok){setError(result.error);return;}const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(result.data.base64),c=>c.charCodeAt(0))],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));const a=document.createElement("a");a.href=url;a.download=result.data.fileName;a.click();URL.revokeObjectURL(url);};
  const poll = async (id:string, status:ImportJobView["status"]) => {
    for(let i=0;i<120&&active.current;i++){await new Promise(resolve=>setTimeout(resolve,1000));const result=await getImportAction(id);if(!result.ok)throw new Error(result.error);if(result.data.status!==status)return result.data;}
    throw new Error("Xử lý lâu hơn dự kiến. Hãy kiểm tra lại sau.");
  };
  const submit = async(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();setError("");setIssues([]);setBusy(true);
    try {
      const started=await startDeviceImportAction(new FormData(e.currentTarget),mapping,Number(from),to?Number(to):undefined);if(!started.ok)throw new Error(started.error);
      const checked=await poll(started.data.id,"validating");
      if(checked.status==="failed")throw new Error(checked.error??"Không thể đọc tệp.");
      if(checked.validRows>0){
        const committed=await commitImportAction(checked.id,true);
        if(!committed.ok)throw new Error(committed.error);
        const result=await poll(checked.id,"committing");
        if(result.status!=="committed")throw new Error(result.error??"Không cập nhật được máy chấm công.");
      }else if(!checked.totalRows){
        setIssues(checked.errors);throw new Error("Không có dòng dữ liệu hợp lệ.");
      }
      router.push(`/user/attendance/devices/import?job=${checked.id}`);
    } catch(e){if(active.current)setError(e instanceof Error?e.message:"Không nhập được file.");} finally{if(active.current)setBusy(false);}
  };
  return <form className={styles.importPage} onSubmit={submit}>
      {missingFile.notice}

    <div className={styles.importContent}>
      <p className={styles.importNote}>Chú ý: Chọn các trường dữ liệu tương ứng từ file excel bạn có để thực hiện import hàng loạt</p>
      <div className={styles.importFields}>
        <label className={styles.importFile}><span>{file||"Đính kèm file excel .xlsx"}</span><UploadSimple size={19}/><input type="file" onInvalid={missingFile.onInvalid} name="file" aria-label="Đính kèm file excel .xlsx" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required disabled={busy} onChange={e=>setFile(e.target.files?.[0]?.name??"")}/></label>
        <p className={styles.importTemplate}>Bạn có thể tải file mẫu <button type="button" onClick={template} disabled={busy}>Tại đây</button></p>
        <button type="button" className={styles.importDisclosure} aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}><CaretDown size={15} style={{transform:expanded?undefined:"rotate(-90deg)"}}/>Thông tin hàng, cột</button>
        {expanded?<>
          <div className={styles.importRange}><label><span className={styles.importFloating}>Từ hàng</span><input aria-label="Từ hàng" placeholder="đầu tiên" type="number" min={2} max={1048576} required value={from} disabled={busy} onChange={e=>setFrom(e.target.value)}/></label><label><span className={to?styles.importFloating:styles.importEmptyLabel}>Đến hàng</span><input aria-label="Đến hàng" placeholder="cuối cùng" type="number" min={Number(from)||2} max={1048576} value={to} disabled={busy} onChange={e=>setTo(e.target.value)}/></label></div>
          <div className={styles.mappingLabels}><span>Trường dữ liệu <b>*</b></span><span>Cột <b>*</b></span></div>
          <div className={styles.mappingRows}>{mapping.map((m,i)=><div className={styles.mappingRow} key={i}><div className={DEVICE_IMPORT_FIELDS.some(f=>f.key===m.field&&"required"in f&&f.required)?styles.requiredMapping:""}><MachineSelect searchable placeholder="Trường dữ liệu" label={`Trường dữ liệu ${i+1}`} value={m.field} disabled={busy} onChange={v=>change(i,"field",v)} options={DEVICE_IMPORT_FIELDS.map(f=>({value:f.key,label:`${f.header}${"required"in f&&f.required?" *":""}`}))}/></div><MachineSelect searchable placeholder="Cột" label={`Cột ${i+1}`} value={m.column} disabled={busy} onChange={v=>change(i,"column",v)} options={Array.from({length:120},(_,n)=>({value:excelColumn(n),label:excelColumn(n)}))}/><button type="button" className={styles.removeMapping} aria-label={`Xóa ánh xạ ${i+1}`} disabled={busy} onClick={()=>setMapping(prev=>prev.filter((_,n)=>n!==i))}><X size={19}/></button></div>)}</div>
          <button type="button" className={styles.addMapping} aria-label="Thêm ánh xạ cột" disabled={busy||mapping.length>=DEVICE_IMPORT_FIELDS.length} onClick={()=>setMapping(prev=>[...prev,{field:"",column:""}])}><Plus size={16}/></button>
        </>:null}
      </div>
      {busy?<p role="status">Đang cập nhật...</p>:null}{error?<p className={styles.error} role="alert">{error}</p>:null}
      {issues.length?<ul className={styles.importErrors}>{issues.map((issue,i)=><li key={i}>Hàng {issue.row}{issue.column?` — ${DEVICE_IMPORT_FIELDS.find(f=>f.key===issue.column)?.header??issue.column}`:""}: {issue.message}</li>)}</ul>:null}
    </div>
    <footer className={styles.importFooter}><button className="primary-button" type="submit" disabled={busy}>{busy?"ĐANG CẬP NHẬT...":"CẬP NHẬT"}</button><Link className="secondary-button" href="/user/attendance/devices" aria-disabled={busy} onClick={e=>{if(busy)e.preventDefault();}}>HỦY BỎ</Link></footer>
  </form>;
}
