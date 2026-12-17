"use client";
import { useImportFileNotice } from "@/components/attendance/import-file-notice";
import Link from "next/link";
import {useRouter} from "next/navigation";
import { ModalDialog } from "@/components/ui/primitives";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {CellValue} from "exceljs";
import { initialShiftMapping, shiftHeaderConflict } from "@/lib/shift-import-mapping";
import {CaretDown,UploadSimple,Export,X,Plus} from "@/lib/icons";
import {MachineSelect} from "@/components/attendance/attendance-machine-select";
import {excelColumn} from "@/lib/attendance-device-import-format";
import {importShiftBatch} from "@/lib/shift-actions";
import type {ShiftBatch} from "@/lib/shift-api";
import { ShiftImportMenu } from "./shift-import-menu";
import { exportShiftRows } from "./shift-settings-board";
import type { ShiftSettingsData } from "@/lib/shift-format";
import board from "./shift-settings-board.module.css";
import styles from "@/components/attendance/attendance-machines.module.css";
import css from "./shift-import.module.css";

const base="/user/attendance/settings/shifts";
const path="/user/attendance/settings/shifts/import";
const required=[0,1,9];
const detail=(id:string)=>`${path}?job=${encodeURIComponent(id)}` as const;
const withSeconds=(stamp:string)=>new Date(stamp).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",minute:"2-digit",second:"2-digit",day:"2-digit",month:"2-digit",year:"numeric"});
const displayTime=(stamp:string)=>new Date(stamp).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",minute:"2-digit",day:"2-digit",month:"2-digit",year:"numeric"});

function textValue(value:CellValue):string{
  if(value==null)return "";
  if(value instanceof Date)return value.toISOString().slice(11,16);
  if(typeof value==="object"){
    if("result" in value&&value.result!=null)return textValue(value.result);
    if("richText" in value)return value.richText.map(t=>t.text).join("").trim();
    if("text" in value)return value.text.trim();
    throw new Error("Có ô Excel lỗi hoặc công thức chưa tính. Vui lòng tính lại rồi lưu tệp.");
  }
  return String(value).trim();
}

export function ShiftImport({labels,batches,history,job,loadCatalog}:{loadCatalog:()=>Promise<ShiftSettingsData>;labels:string[];batches:ShiftBatch[];history:boolean;job?:string}){
  const missingFile = useImportFileNotice();
  const router=useRouter();
  const [completed,setCompleted]=useState<{job:string;success:number}>();
  const notice=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if (completed && !notice.current?.open) notice.current?.showModal();
  },[completed]);
  const viewResult=()=>{
    if (completed) router.push(detail(completed.job));
    setCompleted(undefined);
  };
  const [file,setFile]=useState<File>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [expanded,setExpanded]=useState(true);
  const [mapping,setMapping]=useState(()=>initialShiftMapping(labels, batches[0]));
  const [from,setFrom]=useState("2"),[to,setTo]=useState("");
  const current=job?batches[0]:undefined;
  const heading=job?"Chi tiết import Ca làm việc":history?"Lịch sử import Ca làm việc":"Import ca làm việc";
  const keys=["Bắt đầu","Cập nhật","Thành công","Trạng thái","Tiến độ","Thực hiện"];
  const line=(b:ShiftBatch)=>[displayTime(b.started),displayTime(b.finished),b.success+"/"+b.total,"Kết thúc","100%",b.actor??"--"];
  const result=(r:{error?:string})=>r.error?"LỖI (1)":"TẠO MỚI";
  const [exporting, setExporting] = useState(false);
  const exportRows=async()=>{
    if (exporting) return;
    setExporting(true);
    setError("");
    try {
      const data = await loadCatalog();
      if (data.source !== "api") { setError(data.error); return; }
      await exportShiftRows(data);
    } catch {
      setError("Không xuất được danh sách ca làm việc.");
    } finally {
      setExporting(false);
    }
  };
  const change=(i:number,key:"field"|"column",value:string)=>setMapping(items=>items.map((item,n)=>n===i?{...item,[key]:value}:item));
  const submit=async(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();if(busy)return;setBusy(true);setError("");
    try{
      if(!file||!file.name.toLowerCase().endsWith(".xlsx")||file.size>10*1024*1024)throw new Error("Chọn tệp .xlsx tối đa 10 MB.");
      const columns=mapping.map(m=>m.column),fields=mapping.map(m=>labels.indexOf(m.field));
      if(fields.includes(-1)||columns.includes("")||new Set(columns).size!==mapping.length||new Set(fields).size!==mapping.length)throw new Error("Chọn đủ trường và cột, không chọn trùng.");
      if(!required.every(n=>fields.includes(n)))throw new Error("Cần Mã ca, Tên ca và Tổng công.");
      const X=await import("exceljs"),book=new X.Workbook();await book.xlsx.load(await file.arrayBuffer());
      const sheet=book.worksheets[0];if(!sheet)throw new Error("Không có trang tính.");
      const first=Number(from||1),last=Number(to||sheet.rowCount);
      if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last<first||last>sheet.rowCount||last-first>=100)throw new Error("Kiểm tra lại phạm vi hàng. Mỗi lần nhập tối đa 100 hàng.");
      if (first > 1) {
        const header = sheet.getRow(first - 1);
        const conflict = shiftHeaderConflict(labels, mapping, column => header.getCell(column).text);
        if (conflict) throw new Error("Cột " + conflict.column + " có tiêu đề khác " + conflict.field + ". Kiểm tra lại ánh xạ trước khi nhập.");
      }
      const rows=[];
      for(let i=first;i<=last;i++){
        const row=sheet.getRow(i),cells=columns.map(c=>textValue(row.getCell(c).value));
        if(cells.some(Boolean))rows.push({cells});
      }
      if(!rows.length)throw new Error("Không tìm thấy dòng dữ liệu.");
      const response=await importShiftBatch(fields,rows,columns);
      if(!response.ok)throw new Error(response.error);
      if (response.data.total === response.data.success) setCompleted(response.data);
      else router.push(detail(response.data.job));
    }catch(e){setError(e instanceof Error?e.message:"Không thể nhập tệp.");}finally{setBusy(false);}
  };
  const columns=Array.from({length:104},(_,i)=>excelColumn(i));
  return <section className={`${css.wrap} ${board.shiftPage} ${history||job ? css.history : ""}`}>
    <header className={board.header}><h2 className={css.heading}>{heading}</h2><div className={board.tools}>
      <button className={board.tool} onClick={exportRows} disabled={exporting} type="button"><Export size={15}/>Export</button><ShiftImportMenu/>
    </div></header>
    {completed && <ModalDialog ref={notice} title="Thông báo" className={board.deleteDialog}
      aria-describedby="shift-import-notice" onCloseRequest={viewResult} onCancel={viewResult}>
      <p id="shift-import-notice" className={css.notice}>Đã import thành công {completed.success} bản ghi</p>
    </ModalDialog>}
    {error&&<p className={styles.error} role="alert">{error}</p>}
    {current && <div className={css.count}>Hiển thị {current.total ? 1 : 0} - {current.total} / {current.total} bản ghi</div>}
    {history||job?<div className={current ? css.detail : css.results}>
      <table className={board.table}><thead><tr>{(current?["STT","Kết quả",...(current.fields??[]).map(i=>labels[i])]:keys).map(k=><th key={k}>{k}</th>)}</tr></thead>
        <tbody>{current?current.rows?.map((r,i)=><tr key={i}><td>{i+1}</td><td>{r.error?<details><summary className={css.failed}>{result(r)}</summary><div className={css.reason}>{r.error}</div></details>:<span className={css.created}>{result(r)}</span>}</td>{r.cells.map((v,n)=><td key={n}>{v||"--"}</td>)}</tr>):
          batches.map(b=><tr key={b.job}>{line(b).map((v,i)=><td key={i}><Link href={detail(b.job)}>{i===5 && b.actor ? <span title={b.actor} aria-label={b.actor} className={css.actor}>{b.actor.trim().split(/\s+/).pop()?.charAt(0).toUpperCase()}</span> : v}</Link></td>)}</tr>)}</tbody>
      </table>
      {!batches.length&&<p>Không tìm thấy kết quả nào</p>}
      {current&&<div className={css.summary}>Người thực hiện:<br/>{current.actor ?? "--"}<br/>
        | Bắt đầu: {withSeconds(current.started)} | Kết thúc: {withSeconds(current.finished)} | Thời lượng: {Math.max(0,Math.floor((Date.parse(current.finished)-Date.parse(current.started))/60000))} phút | Import thành công: {current.success}/{current.total} bản ghi
      </div>}
    </div>:<form className={`${styles.importPage} ${css.form}`} onSubmit={submit}>
      {missingFile.notice}
      <div className={`${styles.importContent} ${css.content}`}>
      <p className={styles.importNote}>Chú ý: Chọn các trường dữ liệu tương ứng từ file excel bạn có để thực hiện import hàng loạt</p>
      <div className={styles.importFields}>
        <label className={`${styles.importFile} ${css.upload}`}><span>Đính kèm file excel .xlsx</span><UploadSimple size={20}/>
          <input type="file" onInvalid={missingFile.onInvalid} required accept=".xlsx" aria-label="Đính kèm file excel .xlsx" disabled={busy} onChange={e=>setFile(e.target.files?.[0])}/>
        </label>
        {file&&<p className={css.filename}>{file.name}</p>}
        <button type="button" aria-expanded={expanded} className={styles.importDisclosure} onClick={()=>setExpanded(!expanded)}><CaretDown size={15} style={{ transform: expanded ? undefined : "rotate(-90deg)" }} />Thông tin hàng, cột</button>
        {expanded&&<>
          <div className={styles.importRange}>
            <label><span className={styles.importFloating}>Từ hàng</span><input type="number" min={1} value={from} placeholder="đầu tiên" disabled={busy} onChange={e=>setFrom(e.target.value)}/></label>
            <label><span className={to ? styles.importFloating : styles.importEmptyLabel}>Đến hàng</span><input type="number" min={Number(from)||1} value={to} disabled={busy} onChange={e=>setTo(e.target.value)}/></label>
          </div>
          <div className={`${styles.mappingLabels} ${css.labels}`}><span>Trường <b>*</b></span><span>Cột <b>*</b></span></div>
          <div className={`${styles.mappingRows} ${css.rows}`}>{mapping.map((m,i)=><div key={i} className={styles.mappingRow}>
            <div className={required.includes(labels.indexOf(m.field)) ? styles.requiredMapping : undefined}>
              <MachineSelect searchable label={`Trường ${i+1}`} placeholder="Trường dữ liệu" required disabled={busy} value={m.field} onChange={v=>change(i,"field",v)}
              options={labels.map((value,n)=>({value,label:value+(required.includes(n)?"*":""),searchTerms:[value]})).filter(o=>o.value===m.field||!mapping.some(x=>x.field===o.value))}/>
            </div>
            <MachineSelect searchable label={`Cột ${i+1}`} placeholder="Cột" required disabled={busy} value={m.column} onChange={v=>change(i,"column",v)}
              options={columns.filter(value=>value===m.column||!mapping.some(x=>x.column===value)).map(value=>({value,label:value}))}/>
            {mapping.length>1&&<button type="button" aria-label={"Xóa ánh xạ "+(i+1)} className={styles.removeMapping} disabled={busy} onClick={()=>setMapping(list=>list.filter((_,n)=>i!==n))}><X size={16}/></button>}
          </div>)}</div>
          <button type="button" aria-label="Thêm ánh xạ" className={styles.addMapping} disabled={busy||mapping.length>=labels.length} onClick={()=>setMapping([...mapping,{field:"",column:""}])}><Plus size={16}/></button>
        </>}
      </div></div>
      <footer className={styles.importFooter}><button className="primary-button" type="submit" disabled={busy}>{busy?"ĐANG NHẬP…":"CẬP NHẬT"}</button><Link className="secondary-button" href={base}>HỦY BỎ</Link></footer>
    </form>}
  </section>;
}
