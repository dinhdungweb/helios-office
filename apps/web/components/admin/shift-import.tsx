"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useId,useState,type FormEvent} from "react";
import type {CellValue} from "exceljs";
import {UploadSimple,Export,X,Plus} from "@/lib/icons";
import {MachineSelect} from "@/components/attendance/attendance-machine-select";
import {excelColumn} from "@/lib/attendance-device-import-format";
import {importShiftBatch} from "@/lib/shift-actions";
import type {ShiftBatch} from "@/lib/shift-api";
import board from "./shift-settings-board.module.css";
import styles from "@/components/attendance/attendance-machines.module.css";
import css from "./shift-import.module.css";

const base="/user/attendance/settings/shifts";
const path="/user/attendance/settings/shifts/import";
const required=[0,1,9];
const historyHref="/user/attendance/settings/shifts/import?history=1";
const detail=(id:string)=>`${path}?job=${encodeURIComponent(id)}` as const;
const displayTime=(stamp:string)=>new Date(stamp).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",minute:"2-digit",day:"2-digit",month:"2-digit",year:"numeric"});

export function ShiftImportMenu(){
  const id=useId();
  return <>
    <button className={board.tool} type="button" popoverTarget={id} onClick={e=>{
      const box=e.currentTarget.getBoundingClientRect(),menu=document.getElementById(id);
      if(menu){menu.style.top=box.bottom+"px";menu.style.right=Math.max(8,innerWidth-box.right)+"px";}
    }}><UploadSimple size={15}/>Import</button>
    <div className={css.menu} id={id} popover="auto">
      <Link href={path}>Import ca làm việc</Link>
      <Link href={historyHref}>Xem lịch sử import ca làm việc</Link>
    </div>
  </>;
}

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

export function ShiftImport({labels,batches,history,job}:{labels:string[];batches:ShiftBatch[];history:boolean;job?:string}){
  const router=useRouter();
  const [file,setFile]=useState<File>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [expanded,setExpanded]=useState(true);
  const [mapping,setMapping]=useState(()=>{
    const previous=batches[0];
    const columns=previous?.columns;
    return columns?.length && previous.fields?.length===columns.length
      ? previous.fields.map((id,i)=>({field:labels[id],column:columns[i]}))
      : [{field:"",column:""}];
  });
  const [from,setFrom]=useState("2"),[to,setTo]=useState("");
  const current=job?batches[0]:undefined;
  const heading=job?"Chi tiết import Ca làm việc":history?"Lịch sử import Ca làm việc":"Import ca làm việc";
  const keys=["Bắt đầu","Cập nhật","Thành công","Trạng thái","Tiến độ","Thực hiện"];
  const line=(b:ShiftBatch)=>[displayTime(b.started),displayTime(b.finished),b.success+"/"+b.total,"Kết thúc","100%",b.actor??"--"];
  const result=(r:{error?:string})=>r.error?"LỖI (1)":"TẠO MỚI";
  const exportRows=async()=>{
    try{
      const X=await import("exceljs"),book=new X.Workbook(),sheet=book.addWorksheet("Sheet1");
      if(current){
        sheet.addRow(["STT","Kết quả",...(current.fields??[]).map(i=>labels[i]),"Lỗi"]);
        current.rows?.forEach((r,i)=>sheet.addRow([i+1,result(r),...r.cells,r.error??""]));
      }else if(history){sheet.addRow(keys);batches.forEach(b=>sheet.addRow(line(b)));}
      else sheet.addRow(labels);
      sheet.getRow(1).font={bold:true};sheet.columns.forEach(c=>{c.width=24});
      const url=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
      const link=document.createElement("a");link.href=url;link.download=(current?"ket-qua":history?"lich-su":"mau")+"-import-ca.xlsx";link.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
    }catch{setError("Không xuất được tệp.");}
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
      const rows=[];
      for(let i=first;i<=last;i++){
        const row=sheet.getRow(i),cells=columns.map(c=>textValue(row.getCell(c).value));
        if(cells.some(Boolean))rows.push({cells});
      }
      if(!rows.length)throw new Error("Không tìm thấy dòng dữ liệu.");
      const response=await importShiftBatch(fields,rows,columns);
      if(!response.ok)throw new Error(response.error);
      router.push(detail(response.data.job));
    }catch(e){setError(e instanceof Error?e.message:"Không thể nhập tệp.");}finally{setBusy(false);}
  };
  const columns=Array.from({length:104},(_,i)=>excelColumn(i));
  return <section className={css.wrap}>
    <header className={board.header}><h2 className={board.tab}>{heading}</h2><div className={board.tools}>
      <button className={board.tool} onClick={exportRows} type="button"><Export size={15}/>Export</button><ShiftImportMenu/>
    </div></header>
    {error&&<p className={styles.error} role="alert">{error}</p>}
    {history||job?<div className={css.results}>
      <table className={board.table}><thead><tr>{(current?["STT","Kết quả",...(current.fields??[]).map(i=>labels[i])]:keys).map(k=><th key={k}>{k}</th>)}</tr></thead>
        <tbody>{current?current.rows?.map((r,i)=><tr key={i}><td>{i+1}</td><td>{r.error?<details><summary>{result(r)}</summary>{r.error}</details>:result(r)}</td>{r.cells.map((v,n)=><td key={n}>{v||"--"}</td>)}</tr>):
          batches.map(b=><tr key={b.job}>{line(b).map((v,i)=><td key={i}><Link href={detail(b.job)}>{v}</Link></td>)}</tr>)}</tbody>
      </table>
      {!batches.length&&<p>Không tìm thấy kết quả nào</p>}
      {current&&<p>Người thực hiện {current.actor} · Bắt đầu {displayTime(current.started)} · Kết thúc {displayTime(current.finished)} · Import thành công {current.success}/{current.total} bản ghi</p>}
      <Link href={current?historyHref:base}>{current?"Xem lịch sử import ca làm việc":"Ca làm việc"}</Link>
    </div>:<form className={`${styles.importPage} ${css.form}`} onSubmit={submit}><div className={`${styles.importContent} ${css.content}`}>
      <p className={styles.importNote}><strong>Chú ý</strong> Chọn các trường dữ liệu tương ứng từ file Excel bạn có để thực hiện import hàng loạt.</p>
      <div className={styles.importFields}>
        <label className={`${styles.importFile} ${css.upload}`}><span>Đính kèm file excel .xlsx</span><UploadSimple size={20}/>
          <input type="file" accept=".xlsx" aria-label="Đính kèm file excel .xlsx" disabled={busy} onChange={e=>setFile(e.target.files?.[0])}/>
        </label>
        {file&&<p className={css.filename}>{file.name}</p>}
        <button type="button" aria-expanded={expanded} className={styles.importDisclosure} onClick={()=>setExpanded(!expanded)}>Thông tin hàng, cột</button>
        {expanded&&<>
          <div className={styles.importRange}>
            <label><span className={styles.importFloating}>Từ hàng</span><input type="number" min={1} value={from} placeholder="đầu tiên" disabled={busy} onChange={e=>setFrom(e.target.value)}/></label>
            <label><span className={styles.importFloating}>Đến hàng</span><input type="number" min={1} value={to} placeholder="cuối cùng" disabled={busy} onChange={e=>setTo(e.target.value)}/></label>
          </div>
          <div className={`${styles.mappingLabels} ${css.labels}`}><span>Trường <b>*</b></span><span>Cột <b>*</b></span></div>
          <div className={styles.mappingRows}>{mapping.map((m,i)=><div key={i} className={styles.mappingRow}>
            <MachineSelect label="Trường" required disabled={busy} value={m.field} onChange={v=>change(i,"field",v)}
              options={labels.map((value,n)=>({value,label:value+(required.includes(n)?"*":"")})).filter(o=>o.value===m.field||!mapping.some(x=>x.field===o.value))}/>
            <MachineSelect label="Cột" required disabled={busy} value={m.column} onChange={v=>change(i,"column",v)}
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
