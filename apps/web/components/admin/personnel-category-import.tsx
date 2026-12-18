"use client";
import type {Route} from "next";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {CellValue} from "exceljs";
import {useImportFileNotice} from "@/components/attendance/import-file-notice";
import {MachineSelect} from "@/components/attendance/attendance-machine-select";
import {ModalDialog} from "@/components/ui/primitives";
import {excelColumn} from "@/lib/attendance-device-import-format";
import {CaretDown,Export,Plus,UploadSimple,X} from "@/lib/icons";
import {importCategoryAction,listCategoryAction} from "@/lib/personnel-category-actions";
import type {CategoryImportBatch,CategoryKind} from "@/lib/personnel-category-types";
import {CATEGORIES,importPath} from "./personnel-category-config";
import {exportCategory,PersonnelCategoryImportMenu} from "./personnel-category-import-menu";
import board from "./shift-settings-board.module.css";
import styles from "@/components/attendance/attendance-machines.module.css";
import css from "./shift-import.module.css";

// HR-24/HR-40: Trial Cài đặt hồ sơ catalogs → Import, built like the shift import (AT-38).
const zone={timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",minute:"2-digit",day:"2-digit",month:"2-digit",year:"numeric"} as const;
const displayTime=(stamp:string)=>new Date(stamp).toLocaleString("vi-VN",zone);
const withSeconds=(stamp:string)=>new Date(stamp).toLocaleString("vi-VN",{...zone,second:"2-digit"});

function textValue(value:CellValue):string{
 if(value==null)return "";
 if(value instanceof Date)throw new Error("Danh mục không nhận ô ngày tháng.");
 if(typeof value==="object"){
  if("result" in value&&value.result!=null)return textValue(value.result);
  if("richText" in value)return value.richText.map(part=>part.text).join("").trim();
  if("text" in value)return value.text.trim();
  throw new Error("Có ô Excel lỗi hoặc công thức chưa tính. Vui lòng tính lại rồi lưu tệp.");
 }
 return String(value).trim();
}

export function PersonnelCategoryImport({kind,labels,batches,history,job}:{kind:CategoryKind;labels:string[];batches:CategoryImportBatch[];history:boolean;job?:string}){
 const {href:base,required}=CATEGORIES[kind];
 const detail=(id:string)=>`${importPath(kind)}?job=${encodeURIComponent(id)}` as Route;
 const missingFile=useImportFileNotice();
 const router=useRouter();
 const notice=useRef<HTMLDialogElement>(null);
 const [completed,setCompleted]=useState<{job:string;success:number}>();
 const [file,setFile]=useState<File>();
 const [busy,setBusy]=useState(false),[exporting,setExporting]=useState(false);
 const [error,setError]=useState("");
 const [expanded,setExpanded]=useState(true);
 // Trial opens with one empty Trường / Cột row.
 const [mapping,setMapping]=useState([{field:"",column:""}]);
 const [from,setFrom]=useState("2"),[to,setTo]=useState("");
 useEffect(()=>{if(completed&&!notice.current?.open)notice.current?.showModal();},[completed]);
 const viewResult=()=>{if(completed)router.push(detail(completed.job));setCompleted(undefined);};
 const current=job?batches[0]:undefined;
 // Trial titles every catalog import page after Nhân sự.
 const heading=job?"Chi tiết import Nhân sự":history?"Lịch sử Import Nhân sự":"Import nhân sự";
 const keys=["Bắt đầu","Cập nhật","Thành công","Trạng thái","Tiến độ","Thực hiện"];
 const line=(batch:CategoryImportBatch)=>[displayTime(batch.started),displayTime(batch.finished),batch.success+"/"+batch.total,"Kết thúc","100%",batch.actor??"--"];
 const exportRows=async()=>{
  if(exporting)return;setExporting(true);setError("");
  try{const result=await listCategoryAction(kind);if(!result.ok){setError(result.error);return;}await exportCategory(kind,result.data.items);}
  catch{setError("Không xuất được danh sách.");}
  finally{setExporting(false);}
 };
 const change=(index:number,key:"field"|"column",value:string)=>setMapping(items=>items.map((item,n)=>n===index?{...item,[key]:value}:item));
 const submit=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();if(busy)return;setBusy(true);setError("");
  try{
   if(!file||!file.name.toLowerCase().endsWith(".xlsx")||file.size>10*1024*1024)throw new Error("Chọn tệp .xlsx tối đa 10 MB.");
   const columns=mapping.map(item=>item.column),fields=mapping.map(item=>labels.indexOf(item.field));
   if(fields.includes(-1)||columns.includes("")||new Set(columns).size!==mapping.length||new Set(fields).size!==mapping.length)throw new Error("Chọn đủ trường và cột, không chọn trùng.");
   if(!required.every(n=>fields.includes(n)))throw new Error("Cần "+required.map(n=>labels[n]).join(" và ")+".");
   const ExcelJS=await import("exceljs"),book=new ExcelJS.Workbook();await book.xlsx.load(await file.arrayBuffer());
   const sheet=book.worksheets[0];if(!sheet)throw new Error("Không có trang tính.");
   const first=Number(from||1),last=Number(to||sheet.rowCount);
   if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last<first||last>sheet.rowCount||last-first>=100)throw new Error("Kiểm tra lại phạm vi hàng. Mỗi lần nhập tối đa 100 hàng.");
   const rows=[];
   for(let index=first;index<=last;index++){
    const row=sheet.getRow(index),cells=columns.map(column=>textValue(row.getCell(column).value));
    if(cells.some(Boolean))rows.push({cells});
   }
   if(!rows.length)throw new Error("Không tìm thấy dòng dữ liệu.");
   const response=await importCategoryAction(kind,fields,rows,columns);
   if(!response.ok)throw new Error(response.error);
   if(response.data.total===response.data.success)setCompleted(response.data);
   else router.push(detail(response.data.job));
  }catch(failure){setError(failure instanceof Error?failure.message:"Không thể nhập tệp.");}finally{setBusy(false);}
 };
 const columns=Array.from({length:104},(_,index)=>excelColumn(index));
 return <section className={`${css.wrap} ${board.shiftPage} ${history||job?css.history:""}`}>
  <header className={board.header}><h2 className={css.heading}>{heading}</h2><div className={board.tools}>
   <button className={board.tool} onClick={exportRows} disabled={exporting} type="button"><Export size={15}/>Export</button><PersonnelCategoryImportMenu kind={kind} className={board.tool}/>
  </div></header>
  {completed&&<ModalDialog ref={notice} title="Thông báo" className={board.deleteDialog} aria-describedby="region-import-notice" onCloseRequest={viewResult} onCancel={viewResult}>
   <p id="region-import-notice" className={css.notice}>Đã import thành công {completed.success} bản ghi</p>
  </ModalDialog>}
  {error&&<p className={styles.error} role="alert">{error}</p>}
  {current&&<div className={css.count}>Hiển thị {current.total?1:0} - {current.total} / {current.total} bản ghi</div>}
  {history||job?<div className={current?css.detail:css.results}>
   <table className={board.table}><thead><tr>{(current?["STT","Kết quả",...(current.fields??[]).map(index=>labels[index])]:keys).map(key=><th key={key}>{key}</th>)}</tr></thead>
    <tbody>{current?current.rows?.map((row,index)=><tr key={index}><td>{index+1}</td><td>{row.error?<details><summary className={css.failed}>LỖI (1)</summary><div className={css.reason}>{row.error}</div></details>:<span className={css.created}>TẠO MỚI</span>}</td>{row.cells.map((value,n)=><td key={n}>{value||"--"}</td>)}</tr>):
     batches.map(batch=><tr key={batch.job}>{line(batch).map((value,index)=><td key={index}><Link href={detail(batch.job)}>{index===5&&batch.actor?<span title={batch.actor} aria-label={batch.actor} className={css.actor}>{batch.actor.trim().split(/\s+/).pop()?.charAt(0).toUpperCase()}</span>:value}</Link></td>)}</tr>)}</tbody>
   </table>
   {!batches.length&&<p>Không tìm thấy kết quả nào</p>}
   {current&&<div className={css.summary}>Người thực hiện:<br/>{current.actor??"--"}<br/>
    | Bắt đầu: {withSeconds(current.started)} | Kết thúc: {withSeconds(current.finished)} | Thời lượng: {Math.max(0,Math.floor((Date.parse(current.finished)-Date.parse(current.started))/60000))} phút | Import thành công: {current.success}/{current.total} bản ghi
   </div>}
  </div>:<form className={`${styles.importPage} ${css.form}`} onSubmit={submit}>
   {missingFile.notice}
   <div className={`${styles.importContent} ${css.content}`}>
    <p className={styles.importNote}>Chú ý: Chọn các trường dữ liệu tương ứng từ file excel bạn có để thực hiện import hàng loạt</p>
    <div className={styles.importFields}>
     <label className={`${styles.importFile} ${css.upload}`}><span>Đính kèm file excel .xlsx</span><UploadSimple size={20}/>
      <input type="file" onInvalid={missingFile.onInvalid} required accept=".xlsx" aria-label="Đính kèm file excel .xlsx" disabled={busy} onChange={event=>setFile(event.target.files?.[0])}/>
     </label>
     {file&&<p className={css.filename}>{file.name}</p>}
     <button type="button" aria-expanded={expanded} className={styles.importDisclosure} onClick={()=>setExpanded(!expanded)}><CaretDown size={15} style={{transform:expanded?undefined:"rotate(-90deg)"}}/>Thông tin hàng, cột</button>
     {expanded&&<>
      <div className={styles.importRange}>
       <label><span className={styles.importFloating}>Từ hàng</span><input type="number" min={1} value={from} placeholder="đầu tiên" disabled={busy} onChange={event=>setFrom(event.target.value)}/></label>
       <label><span className={to?styles.importFloating:styles.importEmptyLabel}>Đến hàng</span><input type="number" min={Number(from)||1} value={to} disabled={busy} onChange={event=>setTo(event.target.value)}/></label>
      </div>
      <div className={`${styles.mappingLabels} ${css.labels}`}><span>Trường <b>*</b></span><span>Cột <b>*</b></span></div>
      <div className={`${styles.mappingRows} ${css.rows}`}>{mapping.map((item,index)=><div key={index} className={styles.mappingRow}>
       <div className={required.includes(labels.indexOf(item.field))?styles.requiredMapping:undefined}>
        <MachineSelect searchable label={`Trường ${index+1}`} placeholder="Trường dữ liệu" required disabled={busy} value={item.field} onChange={value=>change(index,"field",value)}
         options={labels.map((value,n)=>({value,label:value+(required.includes(n)?"*":""),searchTerms:[value]})).filter(option=>option.value===item.field||!mapping.some(other=>other.field===option.value))}/>
       </div>
       <MachineSelect searchable label={`Cột ${index+1}`} placeholder="Cột" required disabled={busy} value={item.column} onChange={value=>change(index,"column",value)}
        options={columns.filter(value=>value===item.column||!mapping.some(other=>other.column===value)).map(value=>({value,label:value}))}/>
       {mapping.length>1&&<button type="button" aria-label={"Xóa ánh xạ "+(index+1)} className={styles.removeMapping} disabled={busy} onClick={()=>setMapping(list=>list.filter((_,n)=>index!==n))}><X size={16}/></button>}
      </div>)}</div>
      <button type="button" aria-label="Thêm ánh xạ" className={styles.addMapping} disabled={busy||mapping.length>=labels.length} onClick={()=>setMapping([...mapping,{field:"",column:""}])}><Plus size={16}/></button>
     </>}
    </div></div>
   <footer className={styles.importFooter}><button className="primary-button" type="submit" disabled={busy}>{busy?"ĐANG NHẬP…":"CẬP NHẬT"}</button><Link className="secondary-button" href={base as Route}>HỦY BỎ</Link></footer>
  </form>}
 </section>;
}
