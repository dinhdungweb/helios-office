import Link from "next/link";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import styles from "@/components/attendance/attendance-subreport.module.css";
import { resolveAttendanceMonth } from "@/lib/attendance-api";
import { getTimesheetData } from "@/lib/timesheet-api";
import { listAttendanceTemplates,getAttendanceTemplateReport } from "@/lib/attendance-template-actions";
import {AttendanceReportMonth} from "@/components/attendance/attendance-report-month";
import {MealReportExport} from "@/components/attendance/meal-report-export";
import type {TemplateReport} from "@/lib/attendance-template-types";

type Mode="shift"|"overtime"|"total";
type MealCell={date:string;value:number|null;issue?:string|null};
type MealRow={id:string;code:string;name:string;department:string;position:string;cells:MealCell[];total:number|null};
const weekDay=(date:string)=>new Intl.DateTimeFormat("vi-VN",{weekday:"short",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"));
export default async function MealAttendancePage({searchParams}:{searchParams:Promise<{month?:string;template?:string;mode?:string;page?:string;q?:string;templateSearch?:string}>}){
  const params=await searchParams,month=resolveAttendanceMonth(params.month),page=Math.max(1,Math.floor(Number(params.page)||1)),q=params.q??"";
  const mode:Mode=params.mode==="overtime"||params.mode==="total"?params.mode:"shift";
  const templates=await listAttendanceTemplates("active",params.templateSearch??"",1);
  const selected=params.template??"";
  const templateResult=selected?await getAttendanceTemplateReport(selected,month,page,q):null;
  const company=!selected?await getTimesheetData({month,page,q}):null;
  let dates:string[]=[],rows:MealRow[]=[],pageCount=1,total=0,from="",to="",error="",template:TemplateReport["template"]|undefined;
  if(templateResult?.ok){
    const data=templateResult.data;template=data.template;dates=data.dates;pageCount=data.pageCount;total=data.total;from=data.from;to=data.to;
    rows=data.items.map(row=>{
      const cells=row.cells.map(cell=>({date:cell.date,value:cell.meal?.[mode]??null,issue:cell.meal?.issue}));
      return {id:row.employee.id,code:row.employee.code,name:row.employee.fullName,department:row.employee.department.name,position:row.employee.position?.name??"—",cells,total:row.mealTotals?row.mealTotals[mode]:cells.some(c=>c.issue&&c.value===null)?null:Math.round(cells.reduce((s,c)=>s+(c.value??0),0)*100)/100};
    });
  }else if(templateResult&&!templateResult.ok)error=templateResult.error;
  else if(company?.source==="api"){
    const sheet=company.sheet;dates=sheet.dates.map(x=>x.date);from=sheet.from;to=sheet.to;pageCount=sheet.pageCount;total=sheet.total;
    rows=sheet.items.map(row=>({id:row.employee.id,code:row.employee.code,name:row.employee.fullName,department:row.employee.department.name,position:row.employee.position?.name??"—",cells:row.cells.map(cell=>({date:cell.date,value:cell.id&&cell.date<=sheet.today?0:null})),total:0}));
  }else if(company)error=company.error;
  const shiftExpression=template?.formulaRows?.find(row=>row.scope==="SHIFTS"&&row.key==="CAL_MEALDAY")?.expression??template?.mealShiftFormula;
  const overtimeExpression=template?.formulaRows?.find(row=>row.scope==="OVERTIMES"&&row.key==="CAL_MEALDAY")?.expression??template?.mealOvertimeFormula;
  const url=(p:number,m:Mode=mode)=>`/user/attendance/timesheet/meals?month=${month}&template=${encodeURIComponent(selected)}&mode=${m}&q=${encodeURIComponent(q)}&page=${p}` as const;
  const headers=["Mã NV","Họ tên","Phòng ban","Vị trí",...dates,"Tổng công ăn"];
  const exported=rows.map(row=>[row.code,row.name,row.department,row.position,...row.cells.map(cell=>cell.issue&&cell.value===null?"Cần đối chiếu":cell.value),row.total]);
  return <UserFrame activeModule="attendance" sidebarItem="timesheet" title={`Bảng chấm công ăn ${from ? `từ ${from.split("-").reverse().join("/")} đến ${to.split("-").reverse().join("/")}` : ""}`}><main className={styles.page}>
    <div className={styles.tabBar}><nav className={styles.tabs} aria-label="Loại công ăn">{([["shift","Công ăn theo ca"],["overtime","Công ăn làm thêm"],["total","Công ăn tổng hợp"]] as const).map(([id,label])=><Link className={id===mode?styles.selected:undefined} key={id} href={url(1,id)}>{label}</Link>)}</nav>
    <form className={styles.reportFilters}><input name="mode" type="hidden" value={mode}/><AttendanceReportMonth key={month} month={month}/><label>Xem theo<select name="template" defaultValue={selected}><option value="">Toàn bộ công ty</option>{template&&!templates.ok&&<option value={template.id}>{template.name}</option>}{templates.ok&&templates.data.items.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}{template&&templates.ok&&!templates.data.items.some(t=>t.id===template!.id)&&<option value={template.id}>{template.name}</option>}</select></label><label>Tìm kiếm<input name="q" defaultValue={q}/></label><button className="secondary-button">Xem</button><Link href="/user/attendance/settings/shifts" className="secondary-button">Cài đặt</Link>{!error&&<MealReportExport rows={exported} headers={headers} fileName={`cong-an-${month}-${mode}.xlsx`}/>}</form></div>
    {templates.ok&&templates.data.total>templates.data.items.length&&<form className={styles.toolbar}><input type="hidden" name="month" value={month}/><input type="hidden" name="mode" value={mode}/><label>Tìm mẫu bảng công<input name="templateSearch" defaultValue={params.templateSearch??""}/></label><button className="secondary-button">Tìm mẫu</button></form>}
    <details className={styles.filterPanel}><summary>Công thức đang áp dụng</summary><p className={styles.notice}>{selected?template?`Kỳ ${from} – ${to}. Công thức ca: ${shiftExpression} · Làm thêm: ${overtimeExpression}.`:"Chọn mẫu có hiệu lực.":"Toàn công ty chưa đặt công thức riêng: CAL_MEALDAY mặc định 0. Chọn mẫu để áp dụng cấu hình công ăn."} Không tự động chuyển sang lương.</p></details>
    <div className={styles.pagination}><span>Hiển thị {rows.length?((page-1)*(templateResult?.ok?templateResult.data.limit:company?.source==="api"?company.sheet.limit:50)+1):0} – {rows.length?((page-1)*(templateResult?.ok?templateResult.data.limit:company?.source==="api"?company.sheet.limit:50)+rows.length):0} / {total} bản ghi</span>{page>1&&<Link href={url(page-1)}>Trang trước</Link>}<span>Trang {page}/{pageCount}</span>{page<pageCount&&<Link href={url(page+1)}>Trang sau</Link>}</div>
    {error?<StateBlock tone="error" title={error}/>:<><div className={styles.tableWrap}><table className={`${styles.table} ${styles.mealTable}`}><thead><tr><th rowSpan={2}>STT</th><th rowSpan={2}>Mã NV</th><th rowSpan={2}>Họ tên</th><th rowSpan={2}>Phòng ban</th><th rowSpan={2}>Vị trí</th>{dates.map(date=><th className={`${styles.numeric} ${[0,6].includes(new Date(date).getUTCDay())?styles.weekend:""}`} key={date}>{weekDay(date)}</th>)}<th rowSpan={2}>Tổng công ăn</th></tr><tr>{dates.map(date=><th className={`${styles.numeric} ${[0,6].includes(new Date(date).getUTCDay())?styles.weekend:""}`} key={date}>{date.slice(8)}/{date.slice(5,7)}</th>)}</tr></thead><tbody>
    <tr><td></td><td></td><td></td><td></td><th>Tổng công ăn theo ngày</th>{dates.map((date,i)=>{const values=rows.map(r=>r.cells[i]);return <td key={date} className={styles.numeric}>{values.some(c=>c?.issue&&c.value===null)?"—":values.some(c=>c?.value!=null)?Math.round(values.reduce((s,c)=>s+(c?.value??0),0)*100)/100:""}</td>;})}<td className={styles.numeric}>{rows.some(r=>r.total===null)?"—":Math.round(rows.reduce((s,r)=>s+(r.total??0),0)*100)/100}</td></tr>
    {rows.map((row,i)=><tr key={row.id}><td>{(page-1)*(templateResult?.ok?templateResult.data.limit:company?.source==="api"?company.sheet.limit:50)+i+1}</td><td>{row.code}</td><td>{row.name}</td><td>{row.department}</td><td>{row.position}</td>{row.cells.map(cell=><td className={`${styles.numeric} ${[0,6].includes(new Date(cell.date).getUTCDay())?styles.weekend:""}`} key={cell.date} title={cell.issue??undefined}>{cell.issue&&cell.value===null?"—":cell.value??""}</td>)}<td className={styles.numeric}>{row.total??"—"}</td></tr>)}</tbody></table></div>
    {rows.some(r=>r.cells.some(c=>c.issue&&c.value===null))&&<p className={styles.notice}>Ô —: dữ liệu chưa đủ hoặc công thức lỗi. Xem chi tiết khi di chuột; không cộng thiếu vào tổng.</p>}
    {!rows.length&&<StateBlock tone="empty" title="Không có nhân sự phù hợp"/>}</>}
  </main></UserFrame>;
}
