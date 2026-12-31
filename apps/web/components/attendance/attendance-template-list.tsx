"use client";
import {AttendanceTabBar} from "./attendance-tab-bar";
import type {TabFilterConfig} from "./attendance-tab-form";
import {TemplatePanel} from "./template-panel";
import automatic from "./automatic-attendance.module.css";
import Link from "next/link";
import {AttendanceListLayout,useAttendanceListLayout,type ListColumn} from "./attendance-list-layout";
import {useSearchParams} from "next/navigation";
import {useAttendanceToolsMenu} from "./attendance-tools-menu";
import {Columns,CaretLeft,CaretRight,Export,GearSix,TextAlignLeft,ArrowSquareOut,Reload,PencilSimple,Copy,SlidersHorizontal,LinkSimple} from "@/lib/icons";
import {useEffect,useRef,useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import {Button} from "@/components/ui/primitives";
import {AttendanceTemplateKeywords} from "./attendance-template-keywords";
import {FormSelect} from "@/components/ui/form-controls";
import {RowActionConfiguration} from "@/components/ui/row-action-configuration";
import {TemplateActionSubmenu} from "./template-action-submenu";
import {DEFAULT_TEMPLATE_MENU,validTemplateMenu,type TemplateMenuAction} from "@/lib/attendance-template-menu";
import {listAttendanceTemplates,setAttendanceTemplateStatus} from "@/lib/attendance-template-actions";
import type {AttendanceTemplate,TemplateList} from "@/lib/attendance-template-types";
import styles from "./attendance-subreport.module.css";
import css from "./attendance-template.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";
const tabFilters: TabFilterConfig = {
  menuDefault:true,
  defaults:["subjectMode","name","active"],
  fields:[
    {field:"subjectMode",label:"Loại đối tượng",kind:"set",placeholder:"Chọn nhiều",options:[{id:"list",name:"Danh sách"},{id:"criteria",name:"Đối tượng"}]},
    {field:"name",label:"Tên bảng chấm công",kind:"text"},
    {field:"active",label:"Hoạt động",kind:"set",placeholder:"Chọn nhiều",options:[{id:"active",name:"Hoạt động"},{id:"inactive",name:"Không hoạt động"}]}
  ]
};
const LIST_COLUMNS:readonly ListColumn[]=[{key:"creator",label:"Người tạo",width:122},{key:"name",label:"Tên bảng chấm công",width:400,required:true,sort:"name"},{key:"subject",label:"Loại đối tượng",width:157,sort:"subjectMode"},{key:"cycle",label:"Chu kỳ công ngày",width:321,sort:"fromDay"},{key:"effective",label:"Thời gian áp dụng",width:288,sort:"effectiveFrom"},{key:"active",label:"Hoạt động",width:147,sort:"active"},{key:"created",label:"Ngày tạo",width:154,sort:"createdAt"}];
const date=(s:string|null)=>s?s.slice(0,10).split("-").reverse().join("/"):"";
const MENU_ENDPOINT="/api/user-preferences/attendance.template.row-actions";
const MENU_ACTIONS={keywords:{label:"Từ khóa",Icon:TextAlignLeft},report:{label:"Đi tới bảng công",Icon:ArrowSquareOut},status:{label:"Trạng thái",Icon:Reload},edit:{label:"Sửa",Icon:PencilSimple},copy:{label:"Nhân bản",Icon:Copy},detail:{label:"Chi tiết",Icon:ArrowSquareOut}};
export function templateReportHref(row:AttendanceTemplate,today:string){
  const month=[row.effectiveFrom.slice(0,7),[today.slice(0,7),row.effectiveTo?.slice(0,7)??today.slice(0,7)].sort()[0]].sort()[1];
  return `/user/attendance/timesheet/boards?template=${row.id}&month=${month}` as const;
}
export function AttendanceTemplateList({panel,data,status,q,today,accountId,systemAdmin,canManage}:{panel?:React.ReactNode;data:TemplateList;status:string;q:string;today:string;accountId:string;systemAdmin:boolean;canManage:boolean}){
  const view=useAttendanceListLayout(LIST_COLUMNS);
  const params=useSearchParams();
  const {ref:viewMenu,onAction:chooseView}=useAttendanceToolsMenu();
  const mode=params.get("view")==="split"?"split":params.get("view")==="slide"?"slide":"default";
  const resetPanel={preview:"",detail_tab:"",detail_sort:"",detail_order:"",detail_page:"",detail_hide:""};
  const {ref:exportMenu,onAction:exportAction}=useAttendanceToolsMenu();
  const router=useRouter();const [selected,setSelected]=useState<string[]>([]);const [error,setError]=useState("");const [pending,startTransition]=useTransition();
  const [menu,setMenu]=useState<{row:AttendanceTemplate;x:number;y:number}|null>(null);const menuRef=useRef<HTMLDivElement>(null);const menuOrigin=useRef<HTMLElement|null>(null);const keywords=useRef<HTMLDialogElement>(null);
  const [actionGroups,setActionGroups]=useState<TemplateMenuAction[][]>(DEFAULT_TEMPLATE_MENU),[configuring,setConfiguring]=useState(false),[menuReady,setMenuReady]=useState(false);
  useEffect(()=>{let current=true;void fetch(MENU_ENDPOINT).then(response=>response.ok?response.json():null).then((result:{value?:unknown}|null)=>{if(current&&validTemplateMenu(result?.value))setActionGroups(result.value);}).catch(()=>{}).finally(()=>{if(current)setMenuReady(true);});return()=>{current=false;};},[]);
  useEffect(()=>{
    if(!menu)return;
    const items=()=>Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)')??[]).filter(item=>item.getClientRects().length>0);
    items()[0]?.focus();
    const close=(event:PointerEvent)=>{if(!menuRef.current?.contains(event.target as Node))setMenu(null);};
    const key=(event:KeyboardEvent)=>{
      if(event.key==="Escape"){event.preventDefault();event.stopPropagation();setMenu(null);menuOrigin.current?.focus();return;}
      if(event.key==="Tab"){setMenu(null);menuOrigin.current?.focus();return;}
      const focused=document.activeElement as HTMLElement;
      if(event.key==="ArrowRight"&&focused.tagName==="SUMMARY"){event.preventDefault();const details=focused.parentElement as HTMLDetailsElement;details.open=true;details.querySelector<HTMLElement>('[role="menuitem"]:not(summary):not(:disabled)')?.focus();return;}
      if(event.key==="ArrowLeft"&&focused.closest("details")){event.preventDefault();const details=focused.closest("details")!;details.open=false;details.querySelector<HTMLElement>("summary")?.focus();return;}
      if(!["ArrowDown","ArrowUp","Home","End"].includes(event.key))return;
      event.preventDefault();const options=items(),index=options.indexOf(document.activeElement as HTMLElement);
      const next=event.key==="Home"?0:event.key==="End"?options.length-1:(index+(event.key==="ArrowUp"?-1:1)+options.length)%options.length;
      options[next]?.focus();
    };
    document.addEventListener("pointerdown",close);document.addEventListener("keydown",key);
    return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",key);};
  },[menu]);
  const editable=(row:AttendanceTemplate)=>canManage&&(systemAdmin||row.createdById===accountId);
  const selectedWritable=selected.length>0&&data.items.filter(row=>selected.includes(row.id)).every(editable);
  const href=(page:number,tab?:string)=>`/user/attendance/timesheet/boards?${view.query({...resetPanel,...(tab?{ctab:"",filter:""}:{}),status:tab??status,q,page:String(page)})}` as const;
  const rowAction=(row:AttendanceTemplate,action:"edit"|"copy")=>{setMenu(null);router.push(`${href(data.page)}&${action}=${row.id}`);};
  function statusChange(ids:string[],active:boolean){setMenu(null);setError("");startTransition(async()=>{const result=await setAttendanceTemplateStatus(ids,active);if(!result.ok){setError(result.error);return;}setSelected([]);router.refresh();});}
  async function exportRows(mode:"page"|"selected"|"all"){
    setError("");try{
      let rows=data.items;
      if(mode==="selected")rows=rows.filter(row=>selected.includes(row.id));
      if(mode==="all"){
        if(data.total>20_000)throw new Error("Có quá nhiều mẫu. Thu hẹp tìm kiếm trước khi xuất.");
        rows=[];for(let page=1;page<=data.pageCount;page++){const result=await listAttendanceTemplates(status,q,page,{filter:params.get("filter")??undefined,sort:view.sort,order:view.sort?view.order:undefined,subjectMode:["list","criteria"].includes(params.get("subjectMode")??"")?params.get("subjectMode")!:undefined});if(!result.ok)throw new Error(result.error);rows.push(...result.data.items);}
      }
      const ExcelJS=await import("exceljs");const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet("Bảng chấm công");
      sheet.addRow(["Người tạo","Tên bảng chấm công","Loại đối tượng","Chu kỳ công ngày","Thời gian áp dụng","Hoạt động","Ngày tạo"]);
      rows.forEach(row=>sheet.addRow([row.creatorName??"",row.name,row.subjectMode==="list"?"Danh sách":"Đối tượng",`${row.fromDay} → ${row.toDay===31?"Cuối tháng":row.toDay} (${row.endNextMonth?"tháng kế tiếp":"hàng tháng"})`,`${date(row.effectiveFrom)}${row.effectiveTo?" → "+date(row.effectiveTo):""}`,row.active?"Hoạt động":"Không hoạt động",date(row.createdAt)]));
      sheet.getRow(1).font={bold:true};sheet.columns.forEach(column=>{column.width=28;});
      const buffer=await workbook.xlsx.writeBuffer();const url=URL.createObjectURL(new Blob([buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));const anchor=document.createElement("a");anchor.href=url;anchor.download="danh-sach-bang-cham-cong.xlsx";anchor.click();URL.revokeObjectURL(url);
    }catch(e){setError(e instanceof Error?e.message:"Không xuất được dữ liệu.");}
  }
  const showMenu=(row:AttendanceTemplate,x:number,y:number)=>{menuOrigin.current=document.getElementById(`template-action-${row.id}`);setMenu({row,x:Math.max(8,Math.min(x,window.innerWidth-252)),y:Math.max(8,Math.min(y,window.innerHeight-360))});};
  return <TemplatePanel split={mode==="split"} detail={panel} closeHref={href(data.page)}>
    <div className={css.listHeading}>
      {!selected.length?<AttendanceTabBar storageKey="templates" title="Bảng chấm công" filterConfig={tabFilters} active={params.get("ctab")||status}
        tabs={([["active","Hoạt động"],["inactive","Không hoạt động"],["all","Tất cả"]] as const).map(([key,label])=>({key,label:label+" ("+data.counts[key]+")",href:href(1,key)}))}/>:<div className={css.selectionActions}><Button variant="text" onClick={()=>setSelected([])}>Bỏ chọn</Button>{selectedWritable&&<><Button disabled={pending} onClick={()=>statusChange(selected,true)}>Hoạt động</Button><Button disabled={pending} onClick={()=>statusChange(selected,false)}>Không hoạt động</Button></>}</div>}

    </div>
    <div className={css.listTools}><div className={css.paging}><AttendanceListLayout columns={LIST_COLUMNS} path="/user/attendance/timesheet/boards" fallbackSort="createdAt"/>
      <details ref={viewMenu} className={automatic.viewMenu} onClick={chooseView}>
        <summary aria-label="Chọn kiểu xem" title="Chọn vị trí phân chia màn hình kiểu xem"><Columns size={16}/></summary>
        <div role="menu"><strong>Chọn kiểu xem</strong>
          {([["default","Mặc định"],["slide","Trượt qua"],["split","Chia đôi"]] as const).map(([key,label])=>
            <Link key={key} role="menuitem" aria-current={mode===key?"true":undefined} scroll={false}
              href={`/user/attendance/timesheet/boards?${view.query({...resetPanel,view:key==="default"?"":key})}`}>{label}</Link>)}
        </div>
      </details>
      <span>{selected.length?`Đã chọn ${selected.length} bản ghi`:`Hiển thị ${data.total?(data.page-1)*data.limit+1:0} – ${Math.min(data.page*data.limit,data.total)} / ${data.total} bản ghi`}</span><FormSelect floating ariaLabel="Trang danh sách mẫu" menuLabel="Trang" placeholder="Trang" value={String(data.page)} options={Array.from({length:data.pageCount},(_,i)=>({value:String(i+1),label:`Trang: ${String(i+1).padStart(2,"0")} / ${String(data.pageCount).padStart(2,"0")}`}))} onValueChange={v=>router.push(href(Number(v)))}/>{data.page>1?<Link href={href(data.page-1)} aria-label="Trang trước"><CaretLeft size={16}/></Link>:<span aria-hidden="true"><CaretLeft size={16}/></span>}{data.page<data.pageCount?<Link href={href(data.page+1)} aria-label="Trang sau"><CaretRight size={16}/></Link>:<span aria-hidden="true"><CaretRight size={16}/></span>}</div>
      <ToolbarMenu className={css.listToolActions}><details ref={exportMenu} className={css.exportMenu} onClick={exportAction}><summary><Export size={16} aria-hidden="true"/>Export</summary><div><button type="button" onClick={()=>void exportRows("all")}>Toàn bộ kết quả tìm kiếm</button><button type="button" onClick={()=>void exportRows("page")}>Trang hiện tại</button>{selected.length>0&&<button type="button" onClick={()=>void exportRows("selected")}>Bản ghi đã chọn ({selected.length})</button>}</div></details><Link href="/user/attendance/settings/timekeeping"><GearSix size={16} aria-hidden="true"/>Cài đặt</Link></ToolbarMenu>
    </div>
    {error&&<p role="alert" className={css.error}>{error}</p>}
    <div className={`${styles.tableWrap} ${css.listTableWrap}`}><table className={`${styles.table} ${css.listTable}`} style={{minWidth:view.minWidth}}><thead><tr><th><input type="checkbox" aria-label="Chọn tất cả mẫu trên trang" checked={data.items.length>0&&selected.length===data.items.length} onChange={e=>setSelected(e.target.checked?data.items.map(row=>row.id):[])}/></th><th hidden={view.isHidden("creator")}>Người tạo</th><th hidden={view.isHidden("name")}>Tên bảng chấm công</th><th hidden={view.isHidden("subject")}>Loại đối tượng</th><th hidden={view.isHidden("cycle")}>Chu kỳ công ngày</th><th hidden={view.isHidden("effective")}>Thời gian áp dụng</th><th hidden={view.isHidden("active")}>Hoạt động</th><th hidden={view.isHidden("created")}>Ngày tạo</th><th aria-label="Thao tác"/></tr></thead><tbody>{data.items.map(row=><tr key={row.id} data-preview={params.get("preview")===row.id||undefined} onContextMenu={event=>{event.preventDefault();showMenu(row,event.clientX,event.clientY);}}><td><input type="checkbox" aria-label={`Chọn ${row.name}`} checked={selected.includes(row.id)} onChange={e=>setSelected(ids=>e.target.checked?[...ids,row.id]:ids.filter(id=>id!==row.id))}/></td><td hidden={view.isHidden("creator")}><span className={css.creatorAvatar} role="img" aria-label={row.creatorName??"Không có người tạo"} title={row.creatorName??"Không có người tạo"}>{(row.creatorName??"—").split(" ").filter(Boolean).slice(-2).map(part=>part[0]).join("")}</span></td><td hidden={view.isHidden("name")}><Link scroll={mode==="default"} prefetch={false} href={mode==="default"?`/user/attendance/timesheet/boards/${row.id}`:`/user/attendance/timesheet/boards?${view.query({...resetPanel,preview:row.id})}`}>{row.name}</Link></td><td hidden={view.isHidden("subject")}>{row.subjectMode==="list"?"Danh sách":"Đối tượng"}</td><td hidden={view.isHidden("cycle")}>{row.fromDay} → {row.toDay===31?"Cuối tháng":row.toDay} ({row.endNextMonth?"tháng kế tiếp":"hàng tháng"})</td><td hidden={view.isHidden("effective")}>{date(row.effectiveFrom)}{row.effectiveTo?` → ${date(row.effectiveTo)}`:""}</td><td hidden={view.isHidden("active")}><span className={row.active?css.statusActive:css.statusInactive}>{row.active?"Hoạt động":"Không hoạt động"}</span></td><td hidden={view.isHidden("created")}>{date(row.createdAt)}</td><td><Button variant="text" id={`template-action-${row.id}`} aria-label={`Thao tác ${row.name}`} aria-haspopup="menu" aria-expanded={menu?.row.id===row.id} aria-controls={menu?.row.id===row.id?"template-row-menu":undefined} onKeyDown={event=>{if(event.key==="ArrowDown"||event.key==="ContextMenu"||(event.shiftKey&&event.key==="F10")){event.preventDefault();const rect=event.currentTarget.getBoundingClientRect();showMenu(row,rect.right-220,rect.bottom);}}} onClick={event=>{const rect=event.currentTarget.getBoundingClientRect();showMenu(row,rect.right-220,rect.bottom);}}>•••</Button></td></tr>)}{!data.items.length&&<tr><td colSpan={LIST_COLUMNS.filter(c=>!view.isHidden(c.key)).length+2} className={css.emptyList}>{q||params.get("subjectMode")?"Không có bảng chấm công phù hợp":"Chưa có bảng chấm công"}</td></tr>}</tbody></table></div>
    {menu&&<div ref={menuRef} id="template-row-menu" className={css.rowMenu} role="menu" onBlur={event=>{if(event.relatedTarget&&!event.currentTarget.contains(event.relatedTarget as Node))setMenu(null);}} aria-label={`Thao tác ${menu.row.name}`} style={{left:menu.x,top:menu.y}}>
      {actionGroups.map((group,index)=><div className={css.menuGroup} role="group" aria-label={`Section ${index+1}`} key={index}>{group.map(action=>{
        const {label,Icon}=MENU_ACTIONS[action];
        if(action==="keywords")return <button key={action} role="menuitem" onClick={()=>{setMenu(null);keywords.current?.showModal();}}><Icon size={16}/>{label}</button>;
        if(action==="report")return menu.row.active?<Link key={action} role="menuitem" href={templateReportHref(menu.row,today)} onClick={()=>setMenu(null)}><Icon size={16}/>{label}</Link>:null;
        if(action==="status")return editable(menu.row)?<div className={css.statusMenu} key={action}><TemplateActionSubmenu label={label} Icon={Icon}>{[true,false].map(active=><button key={String(active)} role="menuitem" disabled={pending||menu.row.active===active} onClick={()=>statusChange([menu.row.id],active)}>{active?"Hoạt động":"Không hoạt động"}{menu.row.active===active&&<span aria-hidden="true">✓</span>}</button>)}</TemplateActionSubmenu></div>:null;
        if(action==="edit"||action==="copy")return (action==="edit"?editable(menu.row):canManage)?<button key={action} role="menuitem" onClick={()=>rowAction(menu.row,action)}><Icon size={16}/>{label}</button>:null;
        return <TemplateActionSubmenu key={action} label={label} Icon={Icon}><Link role="menuitem" href={`/user/attendance/timesheet/boards/${menu.row.id}`} onClick={()=>setMenu(null)}><ArrowSquareOut size={16}/>Xem chi tiết</Link><button role="menuitem" onClick={()=>{const url=new URL(`/user/attendance/timesheet/boards/${menu.row.id}`,window.location.origin).href;void navigator.clipboard.writeText(url).then(()=>{setMenu(null);menuOrigin.current?.focus();}).catch(()=>setError("Không sao chép được đường dẫn. Vui lòng cho phép truy cập bảng nhớ tạm."));}}><LinkSimple size={16}/>Sao chép đường dẫn</button><Link role="menuitem" href={`/user/attendance/timesheet/boards/${menu.row.id}`} target="_blank" rel="noopener noreferrer" onClick={()=>setMenu(null)}><ArrowSquareOut size={16}/>Mở tab mới</Link></TemplateActionSubmenu>;
      })}</div>)}
      <button role="menuitem" className={css.configureMenu} disabled={!menuReady} onClick={()=>{setMenu(null);setConfiguring(true);}}><SlidersHorizontal size={16}/>Tùy chỉnh</button>
    </div>}
    {configuring&&<RowActionConfiguration title="Tùy chỉnh tác vụ chuột phải Bảng chấm công" groups={actionGroups} defaults={DEFAULT_TEMPLATE_MENU} actions={MENU_ACTIONS} endpoint={MENU_ENDPOINT} onDone={setActionGroups} onClose={()=>{setConfiguring(false);menuOrigin.current?.focus();}}/>}
    <AttendanceTemplateKeywords ref={keywords} onClose={()=>{keywords.current?.close();menuOrigin.current?.focus();}}/>
  </TemplatePanel>;
}
