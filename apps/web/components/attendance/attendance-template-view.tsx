"use client";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";
import Link from "next/link";
import {useRef,useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import {ArrowSquareOut,CaretLeft,CaretRight,Copy,Key,PencilSimple,Reload} from "@/lib/icons";
import {setAttendanceTemplateStatus} from "@/lib/attendance-template-actions";
import type {AttendanceTemplate,TemplatePeople} from "@/lib/attendance-template-types";
import type {TimesheetHistoryEntry} from "@/lib/attendance-actions";
import {AttendanceTemplateDetails} from "./attendance-template-details";
import {AttendanceTemplateKeywords} from "./attendance-template-keywords";
import {AttendanceListLayout,useAttendanceListLayout,type ListColumn} from "./attendance-list-layout";
import {useAttendanceToolsMenu} from "./attendance-tools-menu";
import {FormSelect} from "@/components/ui/form-controls";
import css from "./attendance-template-view.module.css";
const columns:readonly ListColumn[]=[{key:"code",label:"Mã nhân sự",width:140,required:true,sort:"code"},{key:"name",label:"Tên nhân sự",width:240,required:true,sort:"fullName"},{key:"department",label:"Phòng ban",width:250},{key:"position",label:"Vị trí",width:240},{key:"jobTitle",label:"Chức vụ",width:180}];
const formatAt=(value:string)=>new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",dateStyle:"short",timeStyle:"short"}).format(new Date(value));
export function AttendanceTemplateView({embedded=false,template,people,tab,month,history,historyError,canEdit,canManage}:{embedded?:boolean;template:AttendanceTemplate;people:TemplatePeople;tab:"general"|"formula";month:string;history:TimesheetHistoryEntry[];historyError?:string;canEdit:boolean;canManage:boolean}){
 const router=useRouter(),view=useAttendanceListLayout(columns,embedded?"detail_":"");
 const [pending,start]=useTransition(),[error,setError]=useState(""),[selected,setSelected]=useState<string[]>([]);
 const keywords=useRef<HTMLDialogElement>(null),origin=useRef<HTMLButtonElement>(null);
 const {ref:statusRef,onAction:statusAction}=useAttendanceToolsMenu();
 const fullPath=`/user/attendance/timesheet/boards/${template.id}` as const;
 const path=embedded?"/user/attendance/timesheet/boards":fullPath;
 const Container=embedded?"section":"main";
 const link=(page:number)=>`${path}?${view.query({page:String(page)})}` as const;
 const changeStatus=(active:boolean)=>{statusRef.current?.removeAttribute("open");setError("");start(async()=>{const result=await setAttendanceTemplateStatus([template.id],active);if(!result.ok)setError(result.error);else router.refresh();});};
 const data={template,items:people.items.map(employee=>({employee})),references:people.references,viewerNames:people.viewers.map(person=>person.fullName)};
 const activity=history.filter(item=>["attendance_template.create","attendance_template.update","attendance_template.status"].includes(item.action));
 const profile=(id:string)=>`/user?customMenu=employee-profile&employeeId=${id}` as const;
 return <Container className={css.page} data-embedded={embedded||undefined}>
  <div className={css.bar}><nav aria-label="Chi tiết mẫu bảng công"><Link scroll={!embedded} href={embedded?`${path}?${view.query({tab:""})}`:path} aria-current={tab==="general"?"page":undefined}>Thông tin chung</Link><Link scroll={!embedded} href={embedded?`${path}?${view.query({tab:"formula"})}`:`${path}?tab=formula`} aria-current={tab==="formula"?"page":undefined}>Công thức chấm công</Link></nav><ToolbarMenu className={css.actions}>
   {embedded&&<Link href={tab==="formula"?`${fullPath}?tab=formula`:fullPath}><ArrowSquareOut size={16}/>Chi tiết</Link>}
   <button ref={origin} type="button" onClick={()=>keywords.current?.showModal()}><Key size={16} aria-hidden/>Từ khóa</button>
   {template.active&&<Link href={`/user/attendance/timesheet/boards?template=${template.id}&month=${month}`}><ArrowSquareOut size={16} aria-hidden/>Đi tới</Link>}
   {canEdit&&<><details ref={statusRef} onClick={statusAction} className={css.statusMenu}><summary><Reload size={16} aria-hidden/>Trạng thái</summary><div><button type="button" disabled={pending||template.active} onClick={()=>changeStatus(true)}>Hoạt động</button><button type="button" disabled={pending||!template.active} onClick={()=>changeStatus(false)}>Không hoạt động</button></div></details><Link href={`/user/attendance/timesheet/boards?edit=${template.id}&returnTo=${tab}`}><PencilSimple size={16} aria-hidden/>Sửa</Link></>}
   {canManage&&<Link href={`/user/attendance/timesheet/boards?copy=${template.id}&returnTo=${tab}`}><Copy size={16} aria-hidden/>Nhân bản</Link>}
  </ToolbarMenu></div>
  {error&&<p className={css.error} role="alert">{error}</p>}
  <div className={`${css.body} ${tab==="formula"?css.formula:""}`}>
   <div className={css.primary}><AttendanceTemplateDetails data={data} view={tab} className={css.details}/>
    {tab==="general"&&<section className={css.card} aria-label="Nhân sự thuộc mẫu"><h2>Nhân sự</h2><div className={css.paging}>
     <AttendanceListLayout prefix={embedded?"detail_":""} columns={columns} path={path} fallbackSort="code" fallbackOrder="asc"/>
     <span>{selected.length?`Đã chọn ${selected.length} bản ghi`:`Hiển thị ${people.total?(people.page-1)*people.limit+1:0} – ${Math.min(people.page*people.limit,people.total)} / ${people.total} bản ghi`}</span>
     {people.pageCount>1&&<><FormSelect floating ariaLabel="Trang nhân sự" menuLabel="Trang" placeholder="Trang" value={String(people.page)} options={Array.from({length:people.pageCount},(_,i)=>({value:String(i+1),label:`Trang ${i+1} / ${people.pageCount}`}))} onValueChange={value=>router.push(link(Number(value)))}/>{people.page>1?<Link href={link(people.page-1)} aria-label="Trang trước"><CaretLeft size={16}/></Link>:<span><CaretLeft size={16}/></span>}{people.page<people.pageCount?<Link href={link(people.page+1)} aria-label="Trang sau"><CaretRight size={16}/></Link>:<span><CaretRight size={16}/></span>}</>}
    </div><div className={css.roster}><table style={{minWidth:view.minWidth}}><thead><tr><th><input type="checkbox" aria-label="Chọn tất cả nhân sự trên trang" checked={people.items.length>0&&selected.length===people.items.length} onChange={event=>setSelected(event.target.checked?people.items.map(person=>person.id):[])}/></th>{columns.map(column=><th key={column.key} hidden={view.isHidden(column.key)}>{column.label}</th>)}</tr></thead><tbody>{people.items.map(person=><tr key={person.id}><td><input type="checkbox" aria-label={`Chọn ${person.fullName}`} checked={selected.includes(person.id)} onChange={event=>setSelected(current=>event.target.checked?[...current,person.id]:current.filter(id=>id!==person.id))}/></td><td><Link href={profile(person.id)}>{person.code}</Link></td><td><Link href={profile(person.id)}>{person.fullName}</Link></td><td hidden={view.isHidden("department")}>{person.department.name}</td><td hidden={view.isHidden("position")}>{person.position?.name??"--"}</td><td hidden={view.isHidden("jobTitle")}>{person.jobTitle?.name??"--"}</td></tr>)}{!people.items.length&&<tr><td colSpan={6}>Không có nhân sự trong phạm vi được phép.</td></tr>}</tbody></table></div></section>}
   </div>
   {tab==="general"&&<aside className={css.card} aria-label="Hoạt động"><h2>Hoạt động</h2>{historyError?<p role="alert" className={css.error}>{historyError}</p>:activity.length?<ol className={css.timeline}>{activity.map(item=><li key={item.id} data-kind={item.action==="attendance_template.create"?"create":"update"}><span className={css.dot} aria-hidden>{item.action==="attendance_template.create"?"+":"✎"}</span><div><p><strong>{item.actor}</strong> {item.label}</p><time dateTime={item.at}>{formatAt(item.at)}</time><p className={css.reference}>ID: {template.id} – {template.name}</p></div></li>)}</ol>:<p className={css.empty}>Chưa có hoạt động.</p>}</aside>}
  </div>
  <AttendanceTemplateKeywords ref={keywords} onClose={()=>{keywords.current?.close();origin.current?.focus();}}/>
 </Container>;
}
