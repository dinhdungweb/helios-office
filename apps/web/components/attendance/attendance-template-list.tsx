"use client";
import Link from "next/link";
import {AttendanceListLayout,useAttendanceListLayout,type ListColumn} from "./attendance-list-layout";
import {useSearchParams} from "next/navigation";
import {useAttendanceToolsMenu} from "./attendance-tools-menu";
import {CaretLeft,CaretRight,Export,GearSix} from "@/lib/icons";
import {useEffect,useRef,useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import {Button,ModalDialog} from "@/components/ui/primitives";
import {FormSelect} from "@/components/ui/form-controls";
import {listAttendanceTemplates,setAttendanceTemplateStatus} from "@/lib/attendance-template-actions";
import type {AttendanceTemplate,TemplateList} from "@/lib/attendance-template-types";
import styles from "./attendance-subreport.module.css";
import css from "./attendance-template.module.css";
const LIST_COLUMNS:readonly ListColumn[]=[{key:"creator",label:"Người tạo",width:130},{key:"name",label:"Tên bảng chấm công",width:440,required:true,sort:"name"},{key:"subject",label:"Loại đối tượng",width:180,sort:"subjectMode"},{key:"cycle",label:"Chu kỳ công ngày",width:366,sort:"fromDay"},{key:"effective",label:"Thời gian áp dụng",width:366,sort:"effectiveFrom"},{key:"active",label:"Hoạt động",width:160,sort:"active"},{key:"created",label:"Ngày tạo",width:134,sort:"createdAt"}];
const date=(s:string|null)=>s?s.slice(0,10).split("-").reverse().join("/"):"";
export function templateReportHref(row:AttendanceTemplate,today:string){
  const month=row.effectiveFrom.slice(0,7)>today.slice(0,7)?row.effectiveFrom.slice(0,7):today.slice(0,7);
  return `/user/attendance/timesheet/boards?template=${row.id}&month=${month}` as const;
}
export function AttendanceTemplateList({data,status,q,today,accountId,systemAdmin,canManage}:{data:TemplateList;status:string;q:string;today:string;accountId:string;systemAdmin:boolean;canManage:boolean}){
  const view=useAttendanceListLayout(LIST_COLUMNS);
  const params=useSearchParams();
  const {ref:exportMenu,onAction:exportAction}=useAttendanceToolsMenu();
  const router=useRouter();const [selected,setSelected]=useState<string[]>([]);const [error,setError]=useState("");const [pending,startTransition]=useTransition();
  const [menu,setMenu]=useState<{row:AttendanceTemplate;x:number;y:number}|null>(null);const menuRef=useRef<HTMLDivElement>(null);const keywords=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(!menu)return;const close=(e:PointerEvent)=>{if(!menuRef.current?.contains(e.target as Node))setMenu(null);};const key=(e:KeyboardEvent)=>{if(e.key==="Escape")setMenu(null);};document.addEventListener("pointerdown",close);document.addEventListener("keydown",key);return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",key);};},[menu]);
  const editable=(row:AttendanceTemplate)=>canManage&&(systemAdmin||row.createdById===accountId);
  const selectedWritable=selected.length>0&&data.items.filter(row=>selected.includes(row.id)).every(editable);
  const href=(page:number,tab=status)=>`/user/attendance/timesheet/boards?${view.query({status:tab,q,page:String(page)})}` as const;
  const rowAction=(row:AttendanceTemplate,action:"edit"|"copy")=>{setMenu(null);router.push(`${href(data.page)}&${action}=${row.id}`);};
  function statusChange(ids:string[],active:boolean){setMenu(null);setError("");startTransition(async()=>{const result=await setAttendanceTemplateStatus(ids,active);if(!result.ok){setError(result.error);return;}setSelected([]);router.refresh();});}
  async function exportRows(mode:"page"|"selected"|"all"){
    setError("");try{
      let rows=data.items;
      if(mode==="selected")rows=rows.filter(row=>selected.includes(row.id));
      if(mode==="all"){
        if(data.total>20_000)throw new Error("Có quá nhiều mẫu. Thu hẹp tìm kiếm trước khi xuất.");
        rows=[];for(let page=1;page<=data.pageCount;page++){const result=await listAttendanceTemplates(status,q,page,{sort:view.sort,order:view.sort?view.order:undefined,subjectMode:["list","criteria"].includes(params.get("subjectMode")??"")?params.get("subjectMode")!:undefined});if(!result.ok)throw new Error(result.error);rows.push(...result.data.items);}
      }
      const ExcelJS=await import("exceljs");const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet("Bảng chấm công");
      sheet.addRow(["Người tạo","Tên bảng chấm công","Loại đối tượng","Chu kỳ công ngày","Thời gian áp dụng","Hoạt động","Ngày tạo"]);
      rows.forEach(row=>sheet.addRow([row.creatorName??"",row.name,row.subjectMode==="list"?"Danh sách":"Đối tượng",`${row.fromDay} → ${row.toDay===31?"Cuối tháng":row.toDay} (${row.endNextMonth?"tháng kế tiếp":"hàng tháng"})`,`${date(row.effectiveFrom)}${row.effectiveTo?" → "+date(row.effectiveTo):""}`,row.active?"Hoạt động":"Không hoạt động",date(row.createdAt)]));
      sheet.getRow(1).font={bold:true};sheet.columns.forEach(column=>{column.width=28;});
      const buffer=await workbook.xlsx.writeBuffer();const url=URL.createObjectURL(new Blob([buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));const anchor=document.createElement("a");anchor.href=url;anchor.download="danh-sach-bang-cham-cong.xlsx";anchor.click();URL.revokeObjectURL(url);
    }catch(e){setError(e instanceof Error?e.message:"Không xuất được dữ liệu.");}
  }
  const showMenu=(row:AttendanceTemplate,x:number,y:number)=>setMenu({row,x:Math.max(8,Math.min(x,window.innerWidth-244)),y:Math.max(8,Math.min(y,window.innerHeight-340))});
  return <>
    <div className={css.listHeading}>
      {!selected.length?<nav className={css.tabs} aria-label="Trạng thái bảng công">{([["active","Hoạt động"],["inactive","Không hoạt động"],["all","Tất cả"]] as const).map(([key,label])=><Link key={key} href={href(1,key)} className={status===key?css.active:undefined}>{label} ({data.counts[key]})</Link>)}</nav>:<div className={css.selectionActions}><Button variant="text" onClick={()=>setSelected([])}>Bỏ chọn</Button>{selectedWritable&&<><Button disabled={pending} onClick={()=>statusChange(selected,true)}>Hoạt động</Button><Button disabled={pending} onClick={()=>statusChange(selected,false)}>Không hoạt động</Button></>}</div>}

    </div>
    <div className={css.listTools}><div className={css.paging}><AttendanceListLayout columns={LIST_COLUMNS} path="/user/attendance/timesheet/boards" fallbackSort="createdAt"/><span>{selected.length?`Đã chọn ${selected.length} bản ghi`:`Hiển thị ${data.total?(data.page-1)*data.limit+1:0} – ${Math.min(data.page*data.limit,data.total)} / ${data.total} bản ghi`}</span><FormSelect floating ariaLabel="Trang danh sách mẫu" menuLabel="Trang" placeholder="Trang" value={String(data.page)} options={Array.from({length:data.pageCount},(_,i)=>({value:String(i+1),label:`Trang ${i+1} / ${data.pageCount}`}))} onValueChange={v=>router.push(href(Number(v)))}/>{data.page>1?<Link href={href(data.page-1)} aria-label="Trang trước"><CaretLeft size={16}/></Link>:<span aria-hidden="true"><CaretLeft size={16}/></span>}{data.page<data.pageCount?<Link href={href(data.page+1)} aria-label="Trang sau"><CaretRight size={16}/></Link>:<span aria-hidden="true"><CaretRight size={16}/></span>}</div>
      <div className={css.listToolActions}><details ref={exportMenu} className={css.exportMenu} onClick={exportAction}><summary><Export size={16} aria-hidden="true"/>Export</summary><div><button type="button" onClick={()=>void exportRows("all")}>Toàn bộ kết quả tìm kiếm</button><button type="button" onClick={()=>void exportRows("page")}>Trang hiện tại</button>{selected.length>0&&<button type="button" onClick={()=>void exportRows("selected")}>Bản ghi đã chọn ({selected.length})</button>}</div></details><Link href="/user/attendance/settings/timekeeping"><GearSix size={16} aria-hidden="true"/>Cài đặt</Link></div>
    </div>
    {error&&<p role="alert" className={css.error}>{error}</p>}
    <div className={`${styles.tableWrap} ${css.listTableWrap}`}><table className={`${styles.table} ${css.listTable}`} style={{minWidth:view.minWidth}}><thead><tr><th><input type="checkbox" aria-label="Chọn tất cả mẫu trên trang" checked={data.items.length>0&&selected.length===data.items.length} onChange={e=>setSelected(e.target.checked?data.items.map(row=>row.id):[])}/></th><th hidden={view.isHidden("creator")}>Người tạo</th><th hidden={view.isHidden("name")}>Tên bảng chấm công</th><th hidden={view.isHidden("subject")}>Loại đối tượng</th><th hidden={view.isHidden("cycle")}>Chu kỳ công ngày</th><th hidden={view.isHidden("effective")}>Thời gian áp dụng</th><th hidden={view.isHidden("active")}>Hoạt động</th><th hidden={view.isHidden("created")}>Ngày tạo</th><th aria-label="Thao tác"/></tr></thead><tbody>{data.items.map(row=><tr key={row.id} onContextMenu={event=>{event.preventDefault();showMenu(row,event.clientX,event.clientY);}}><td><input type="checkbox" aria-label={`Chọn ${row.name}`} checked={selected.includes(row.id)} onChange={e=>setSelected(ids=>e.target.checked?[...ids,row.id]:ids.filter(id=>id!==row.id))}/></td><td hidden={view.isHidden("creator")}><span className={css.creatorAvatar} role="img" aria-label={row.creatorName??"Không có người tạo"} title={row.creatorName??"Không có người tạo"}>{(row.creatorName??"—").split(" ").filter(Boolean).slice(-2).map(part=>part[0]).join("")}</span></td><td hidden={view.isHidden("name")}>{row.active?<Link href={templateReportHref(row,today)}>{row.name}</Link>:row.name}</td><td hidden={view.isHidden("subject")}>{row.subjectMode==="list"?"Danh sách":"Đối tượng"}</td><td hidden={view.isHidden("cycle")}>{row.fromDay} → {row.toDay===31?"Cuối tháng":row.toDay} ({row.endNextMonth?"tháng kế tiếp":"hàng tháng"})</td><td hidden={view.isHidden("effective")}>{date(row.effectiveFrom)}{row.effectiveTo?` → ${date(row.effectiveTo)}`:""}</td><td hidden={view.isHidden("active")}><span className={row.active?css.statusActive:css.statusInactive}>{row.active?"Hoạt động":"Không hoạt động"}</span></td><td hidden={view.isHidden("created")}>{date(row.createdAt)}</td><td><Button variant="text" aria-label={`Thao tác ${row.name}`} aria-haspopup="menu" onClick={event=>{const rect=event.currentTarget.getBoundingClientRect();showMenu(row,rect.right-220,rect.bottom);}}>•••</Button></td></tr>)}{!data.items.length&&<tr><td colSpan={LIST_COLUMNS.filter(c=>!view.isHidden(c.key)).length+2} className={css.emptyList}>{q||params.get("subjectMode")?"Không có bảng chấm công phù hợp":"Chưa có bảng chấm công"}</td></tr>}</tbody></table></div>
    {menu&&<div ref={menuRef} className={css.rowMenu} role="menu" aria-label={`Thao tác ${menu.row.name}`} style={{left:menu.x,top:menu.y}}><button role="menuitem" onClick={()=>{setMenu(null);keywords.current?.showModal();}}>Từ khóa</button>{menu.row.active&&<Link role="menuitem" href={templateReportHref(menu.row,today)} onClick={()=>setMenu(null)}>Đi tới bảng công</Link>}{editable(menu.row)&&<><button role="menuitem" disabled={pending} onClick={()=>statusChange([menu.row.id],!menu.row.active)}>{menu.row.active?"Không hoạt động":"Hoạt động"}</button><button role="menuitem" onClick={()=>rowAction(menu.row,"edit")}>Sửa</button></>}{canManage&&<button role="menuitem" onClick={()=>rowAction(menu.row,"copy")}>Nhân bản</button>}{menu.row.active&&<Link role="menuitem" href={`${templateReportHref(menu.row,today)}&tab=detail`} onClick={()=>setMenu(null)}>Chi tiết bảng công</Link>}</div>}
    <ModalDialog ref={keywords} title="Từ khóa chấm công" onCloseRequest={()=>keywords.current?.close()}><div className={css.keywordContent}><p>Các đại lượng hiện có của bộ tính công:</p><dl><dt>WORKED_MINUTES</dt><dd>Phút làm việc thực tính của ca</dd><dt>WORK_UNITS</dt><dd>Công làm việc của ca</dd><dt>PAID_LEAVE_UNITS</dt><dd>Công nghỉ hưởng lương</dd><dt>LATE_MINUTES / EARLY_MINUTES</dt><dd>Phút đi muộn / về sớm</dd><dt>OUTSIDE_MINUTE</dt><dd>Phút ra ngoài trong ca, từ chốt Ra đến chốt Vào tiếp theo (bật ở Cài đặt chấm công)</dd><dt>OVERTIME_MINUTES</dt><dd>Phút làm thêm đã duyệt trong ngày</dd><dt>CAL_MEALDAY</dt><dd>Kết quả công thức công ăn theo ca hoặc làm thêm</dd></dl></div></ModalDialog>
  </>;
}
