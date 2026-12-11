"use client";
import {useCallback,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {Clock,Plus,Reload} from "@/lib/icons";
import {recalculateAttendanceTemplate} from "@/lib/attendance-template-actions";
import {ConfirmTaskDialog,TimesheetHistoryPanel} from "./timesheet-toolbar-actions";
import css from "./attendance-subreport.module.css";

export function AttendanceTemplateOperations({id,month,canManage,locked=false}:{id:string;month:string;canManage:boolean;locked?:boolean}){
 const router=useRouter(),[task,setTask]=useState<"all"|"missing"|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState(""),[history,setHistory]=useState(false);
 const origin=useRef<HTMLButtonElement|null>(null);
 const closeHistory=useCallback(()=>{setHistory(false);origin.current?.focus();},[]);
 const closeTask=()=>{if(busy)return;setTask(null);origin.current?.focus();};
 async function submit(){
  if(!task)return;setBusy(true);setError("");setMessage("");
  const result=await recalculateAttendanceTemplate(id,month,task);setBusy(false);
  if(!result.ok){setError(result.error);return;}
  if(result.data.job?.status==="failed"){setError("Tính lại chưa thành công. Kiểm tra lịch sử tính công rồi thử lại.");return;}
  setTask(null);origin.current?.focus();
  setMessage(result.data.job?result.data.job.status==="queued"||result.data.job.status==="running"?"Đã đưa vào hàng chờ tính lại công trong phạm vi mẫu.":"Đã tính lại dữ liệu công trong phạm vi mẫu.":"Không có nhân sự cần tính thêm trong kỳ.");
  router.refresh();
 }
 return <>{canManage&&<><button type="button" className={css.toolButton} disabled={busy||locked} title="Tính công cho nhân sự mới của mẫu chưa có dữ liệu trong kỳ" onClick={event=>{origin.current=event.currentTarget;setError("");setTask("missing");}}><Plus size={16} aria-hidden/>Thêm người</button><button type="button" className={css.toolButton} disabled={busy||locked} title="Tính toán lại toàn bộ nhân sự thuộc mẫu và phạm vi được phép" onClick={event=>{origin.current=event.currentTarget;setError("");setTask("all");}}><Reload size={16} aria-hidden/>Tính toán</button></>}<button type="button" className={css.toolButton} onClick={event=>{origin.current=event.currentTarget;setHistory(true);}}><Clock size={16} aria-hidden/>Lịch sử</button>{message&&<span role="status">{message}</span>}{task&&<ConfirmTaskDialog busy={busy} error={error} onConfirm={()=>void submit()} onClose={closeTask}/>} {history&&<TimesheetHistoryPanel key={id+month} month={month} templateId={id} onClose={closeHistory}/>}</>;
}
