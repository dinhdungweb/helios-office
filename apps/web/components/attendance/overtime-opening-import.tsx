"use client";
import Link from "next/link";
import {useEffect,useState,type FormEvent} from "react";
import {FormSelect} from "@/components/ui/form-controls";
import {FormInput} from "@/components/ui/primitives";
import {downloadOpening,importOpening,openingCount} from "@/lib/attendance-template-actions";
import {ConfirmTaskDialog} from "./timesheet-toolbar-actions";
import css from "./timesheet-workday-import.module.css";

const actions=[
  {value:"replace",label:"Nhập / ghi đè số dư"},
  {value:"remove",label:"Xoá số dư của nhân sự trong file"},
  {value:"clear",label:"Xoá toàn bộ số dư của năm"}
];
const months=Array.from({length:12},(_,i)=>({value:String(i+1).padStart(2,"0"),label:String(i+1)}));

export function OvertimeOpeningImport({month,current,templateId}:{month:string;current:string;templateId?:string}){
  const previous=new Date(Date.UTC(Number(current.slice(0,4)),Number(current.slice(5))-2,1)).toISOString();
  const [action,setAction]=useState("replace");
  const [year,setYear]=useState(previous.slice(0,4));
  const [cutoff,setCutoff]=useState(previous.slice(5,7));
  const [count,setCount]=useState<number|null>(null);
  const [pending,setPending]=useState<FormData|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [filename,setFilename]=useState("");
  const [reload,setReload]=useState(0);
  const back=templateId?`/user/attendance/timesheet/boards?template=${templateId}&month=${month}` as const:`/user/attendance/timesheet?month=${month}` as const;
  useEffect(()=>{
    let stale=false;
    if(/^20\d\d$/.test(year))void openingCount(month,year,templateId).then(result=>{
      if(stale)return;
      if(result.ok)setCount(result.data.count);
      else setError(result.error);
    }).catch(()=>{if(!stale)setError("Không tải được số dư.");});
    return ()=>{stale=true;};
  },[year,month,templateId,reload]);
  async function download(){
    const result=await downloadOpening();
    if(!result.ok){setError(result.error);return;}
    const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(result.data.base64),c=>c.charCodeAt(0))],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
    const anchor=document.createElement("a");
    anchor.href=url;anchor.download="Import số dư giờ làm thêm lũy kế.xlsx";anchor.click();
    URL.revokeObjectURL(url);
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(count===null||busy)return;
    const data=new FormData();
    if(action!=="clear"){
      const file=new FormData(event.currentTarget).get("file");
      if(!(file instanceof File)||!file.size||file.size>5*1024*1024||!file.name.toLowerCase().endsWith(".xlsx")){
        setError("Chọn một tệp .xlsx tối đa 5 MB.");return;
      }
      data.set("file",file);
    }
    data.set("month",month);data.set("year",year);data.set("action",action);data.set("cutoffMonth",cutoff);
    if(templateId)data.set("templateId",templateId);
    if(action==="clear")data.set("confirmCount",String(count));
    setError("");setMessage("");
    if(action==="replace")await save(data);
    else setPending(data);
  }
  async function save(data:FormData){
    setPending(null);setBusy(true);
    try{
      const result=await importOpening(data);
      if(!result.ok){setError(result.error);setReload(n=>n+1);return;}
      setCount(result.data.count);
      setMessage((action==="replace"?"Đã ghi":"Đã xoá")+" số dư của "+result.data.changed+" nhân sự. Hãy tính lại công các tháng sau tháng chốt.");
    }catch{setError("Không xác nhận được kết quả. Tải lại để kiểm tra số dư.");}
    finally{setBusy(false);}
  }
  return <form onSubmit={submit} className={css.page}>
    <div className={css.body+" "+css.opening}>
      <p>Số dư là tổng giờ làm thêm từ 01/01 tới <b>hết tháng công được chọn</b>. Chỉ chọn tháng công đã kết thúc.</p>
      <p className={css.lead}>Hệ thống sẽ bắt đầu import từ dòng thứ 3. Các cột import của file excel bao gồm</p>
      <p><b>Cột A</b> ghi số thứ tự của dòng import</p>
      <p><b>Cột B</b> ghi mã nhân sự hoặc mã chấm công cần import</p>
      <p><b>Cột C</b> ghi họ và tên nhân sự</p>
      <p><b>Cột D</b> ghi phòng ban nhân sự</p>
      <p><b>Cột E → J</b> ghi giờ làm thêm TRONG ngưỡng (miễn thuế) lần lượt cho ngày thường, ngày nghỉ, ngày lễ. Mỗi loại ghi ca ngày trước, ca đêm sau.</p>
      <p><b>Cột K → P</b> ghi giờ làm thêm VƯỢT ngưỡng (chịu thuế), cùng thứ tự với cột E → J</p>
      <p>Bạn có thể tải file mẫu <button className={css.link} type="button" onClick={download}>tại đây</button></p>
      <p className={css.lead}>Những lưu ý khi import</p>
      <p>- Import lại trong cùng năm sẽ ghi đè số dư cũ của các nhân sự có trong file. Ô để trống được tính là 0, dòng để trống toàn bộ sẽ bị bỏ qua.</p>
      <p>- Sau khi import, cần tính lại công các tháng sau tháng chốt để số dư có hiệu lực.</p>
      <p>- Với kỳ công lệch tháng dương lịch (ví dụ 26 → 25), trần giờ làm thêm của tháng chứa ngày chốt chỉ tính phần sau ngày chốt.</p>
      <p>- <b>Xoá số dư của nhân sự trong file</b> chỉ cần cột B, có thể dùng lại file đã import. Chỉ xoá số dư của năm được chọn, dữ liệu làm thêm thực tế giữ nguyên.</p>
      <p>- <b>Xoá toàn bộ số dư của năm</b> không cần file. Chỉ xoá số dư của nhân sự bạn có quyền quản lý trong bảng chấm công này. Sau khi xoá cần tính lại công các tháng sau ngày chốt.</p>
      <p aria-live="polite">{count===null?(/^20\d\d$/.test(year)?"Đang kiểm tra số dư…":"Nhập năm từ 2000 đến 2099."):`Năm ${year} đã có số dư của ${count} nhân sự.`}</p>
      <div className={css.openingControls}>
        <div className={css.openingField}><span>Thao tác</span>
          <FormSelect floating required disabled={busy} ariaLabel="Thao tác" menuLabel="Thao tác" placeholder="Thao tác" options={actions} value={action} onValueChange={v=>{setAction(v);setMessage("");setError("");setFilename("");}}/>
        </div>
        <div className={css.openingPair}>
          <div className={css.openingField}><span>Tháng công chốt số dư</span>
            <FormSelect floating required disabled={busy} ariaLabel="Tháng công chốt số dư" menuLabel="Tháng công chốt số dư" placeholder="Chọn tháng" value={cutoff} onValueChange={v=>{setCutoff(v);setMessage("");}} options={months}/>
          </div>
          <div className={css.openingField}><span>Năm</span>
            <FormInput aria-label="Năm" required disabled={busy} inputMode="numeric" maxLength={4} pattern="20[0-9]{2}" value={year} onChange={e=>{setYear(e.target.value);setCount(null);setMessage("");setError("");}}/>
          </div>
        </div>
        {action!=="clear"&&<label className={css.openingFile}>Đính kèm file excel .xlsx
          <input key={action} name="file" type="file" required disabled={busy} accept=".xlsx" onChange={e=>{setFilename(e.target.files?.[0]?.name??"");setMessage("");setError("");}}/>
          {filename&&<span>{filename}</span>}
        </label>}
      </div>
      {error&&<p role="alert" className={css.error}>{error}</p>}
      {message&&<p role="status" className={css.done}>{message}</p>}
    </div>
    {pending&&<ConfirmTaskDialog busy={busy} error="" onClose={()=>setPending(null)} onConfirm={()=>void save(pending)}
      message={"Xoá số dư năm "+year+" của "+(action==="clear"?count+" nhân sự trong phạm vi bảng công này":"các nhân sự trong "+filename)+"? Giờ làm thêm thực tế được giữ nguyên."}/>}
    <footer className={css.footer}><button type="submit" className={css.submit} disabled={busy||count===null||action==="clear"&&count===0}>{busy?"ĐANG XỬ LÝ…":"CẬP NHẬT"}</button><Link href={back} className={css.cancel}>HỦY BỎ</Link></footer>
  </form>;
}
