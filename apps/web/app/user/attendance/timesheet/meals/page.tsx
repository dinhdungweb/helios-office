import { mealReportValue, mealBoardCell, mealCalendarCells } from "@/lib/attendance-subreports";
import { StaffReportTable } from "@/components/attendance/staff-report-table";
import Link from "next/link";
import type {Route} from "next";
import heading from "@/components/attendance/timesheet.module.css";
import {AttendanceTabBar} from "@/components/attendance/attendance-tab-bar";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import styles from "@/components/attendance/attendance-subreport.module.css";
import { resolveAttendanceMonth } from "@/lib/attendance-api";
import { getTimesheetData } from "@/lib/timesheet-api";
import { listAttendanceTemplates,getMealTemplateReport } from "@/lib/attendance-template-actions";
import { getAttendanceModuleTabs } from "@/lib/attendance-module";
import {MealReportControls} from "@/components/attendance/meal-report-controls";
import {AttendancePageSearch} from "@/components/attendance/attendance-page-search";
import {GearSix} from "@/lib/icons";
import {MealReportExport} from "@/components/attendance/meal-report-export";
import type {TemplateReport} from "@/lib/attendance-template-types";
import {getOrgFilterOptions} from "@/lib/contract-form-options";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

const staffHeaders = [["mealCode", "Mã NV"], ["mealName", "Họ và tên"], ["mealDepartment", "Phòng ban"], ["mealPosition", "Vị trí"]] as const;
type MealSorting = { sort: string; order: "asc" | "desc" };
type Mode="shift"|"overtime"|"total";
// AT-37: a worked day contributes one marker, even when it contains several shifts.
// red on an absent day, blank when the day has nothing to count (no shift / no overtime).
type MealCell={blankShift?:boolean;date:string;shown:boolean;count:number;value:number|null;absent:boolean;issue?:string|null};
type Organization = {departmentId?:string;positionId?:string};
type MealRow=Organization & {id:string;employeeId:string;code:string;name:string;department:string;position:string;cells:MealCell[];count:number;total:number|null;standardUnits:number|null};
const round=(n:number)=>Math.round(n*100)/100;
const dayStyle = (date:string) => {
  const day = new Date(date+"T00:00:00Z").getUTCDay();
  return day === 0 ? styles.sunday : day === 6 ? styles.weekend : "";
};
const weekDay=(date:string)=>["CN","T2","T3","T4","T5","T6","T7"][new Date(date+"T00:00:00Z").getUTCDay()];
export default async function MealAttendancePage({searchParams}:{searchParams:Promise<Organization & {month?:string;template?:string;mode?:string;page?:string;q?:string;ctab?:string;filter?:string;sort?:string;order?:string}>}){
  const params=await searchParams,month=resolveAttendanceMonth(params.month),page=Math.max(1,Math.floor(Number(params.page)||1)),q=params.q??"";
  const organization:Organization = {
    ...(params.departmentId ? {departmentId:params.departmentId} : {}),
    ...(params.positionId ? {positionId:params.positionId} : {})
  };
  const field = staffHeaders.find(([key]) => key === params.sort)?.[0];
  const sorting: MealSorting | undefined = field ? { sort: field, order: params.order === "desc" ? "desc" : "asc" } : undefined;
  const mode:Mode=params.mode==="overtime"||params.mode==="total"?params.mode:"shift";
  // AT-57: a custom tab (THÊM TAB) adds ctab + filter to the link; the filter goes to the API as is.
  const ctab=params.ctab??"",filter=ctab?params.filter??"":"";
  const [templates,filterOptions,tabs]=await Promise.all([
    listAttendanceTemplates("active","",1), getOrgFilterOptions(), getAttendanceModuleTabs("timesheet")
  ]);
  const settings = tabs.find(tab => tab.key === "settings");
  const selected=params.template??"";
  const {templateResult,company,dates,rows,pageCount,total,from,to,today,error}=await loadMealPage(selected,month,page,q,filter,mode,sorting,organization);
  async function loadAction(exportMode:Mode, exportPage:number){
    "use server";
    if(!["total","shift","overtime"].includes(exportMode)||!Number.isSafeInteger(exportPage)||exportPage<1) throw new Error("Invalid meal export request");
    const data=await loadMealPage(selected,month,exportPage,q,filter,exportMode,sorting,organization);
    if(data.error)throw new Error(data.error);
    return {dates:data.dates,pageCount:data.pageCount,total:data.total,employeeIds:data.rows.map(row=>row.employeeId),rows:data.rows.map(row=>[
      row.code,row.name,row.position==="--"?null:row.position,row.department||null,
      ...row.cells.map(cell=>cell.shown?mealReportValue(exportMode,cell.count,cell.value):null),
      mealReportValue(exportMode,row.count,row.total),row.standardUnits
    ])};
  }
  const progress=(templateResult?.ok?templateResult.data.progress:company?.source==="api"?company.sheet.progress:null)??100;
  const url=(p:number,sort=sorting,org=organization)=>`/user/attendance/timesheet/meals?month=${month}&template=${encodeURIComponent(selected)}&mode=${mode}&q=${encodeURIComponent(q)}&page=${p}${org.departmentId?"&departmentId="+encodeURIComponent(org.departmentId):""}${org.positionId?"&positionId="+encodeURIComponent(org.positionId):""}${sort?`&sort=${sort.sort}&order=${sort.order}`:""}${ctab?`&ctab=${encodeURIComponent(ctab)}&filter=${encodeURIComponent(filter)}`:""}` as const;
  return <UserFrame activeModule="attendance" sidebarItem="timesheet" title={<span className={heading.heading}>{`Bảng chấm công ăn ${from ? `từ ${from.split("-").reverse().join("/")} đến ${to.split("-").reverse().join("/")}` : ""}`}{!error?<small>Tiến trình tính công: {progress}%</small>:null}</span>} search={<AttendancePageSearch q={q} hidden={{month,template:selected,mode,...sorting,...organization,...(ctab?{ctab,filter}:{})}}/>}><main className={styles.page}>
    <div className={`${styles.tabBar} ${styles.mealTabs}`}><AttendanceTabBar storageKey="meals" title="Bảng chấm công ăn" active={ctab||mode} filterConfig={{defaults:["departmentIds","positionIds"],fields:[{field:"departmentIds",label:"Phòng ban",kind:"set",options:filterOptions.departments,placeholder:"Chọn phòng ban"},{field:"positionIds",label:"Vị trí",kind:"set",options:filterOptions.positions},{field:"jobTitleIds",label:"Chức vụ",kind:"set",options:filterOptions.jobTitles}]}} tabs={([["shift","Công ăn theo ca"],["overtime","Công ăn làm thêm"],["total","Công ăn tổng hợp"]] as const).map(([id,label])=>({key:id,label,href:(`/user/attendance/timesheet/meals?mode=${id}`) as Route}))}/>
    <ToolbarMenu className={styles.reportTools}><MealReportControls organization={organization} sorting={sorting} ctab={ctab} filter={filter} month={month} mode={mode} selected={selected} q={q} pageCount={templates.ok?templates.data.pageCount:null}  options={templates.ok?templates.data.items.map(({id,name})=>({id,name})):[]}/>{!error&&<MealReportExport month={month} loadAction={loadAction}/>}{settings && <Link href={settings.href as Route} className={styles.toolButton}><GearSix size={16} aria-hidden="true"/>{settings.label}</Link>}</ToolbarMenu></div>
    {rows.length>0&&<div className={styles.pagination}><span>Hiển thị {rows.length?((page-1)*(templateResult?.ok?templateResult.data.limit:company?.source==="api"?company.sheet.limit:50)+1):0} - {rows.length?((page-1)*(templateResult?.ok?templateResult.data.limit:company?.source==="api"?company.sheet.limit:50)+new Set(rows.map(row=>row.employeeId)).size):0} / {total} bản ghi</span>{pageCount>1&&<><span>Trang: {String(page).padStart(2,"0")} / {String(pageCount).padStart(2,"0")}</span>{page>1?<Link aria-label="Trang trước" href={url(page-1)}>‹</Link>:<span aria-disabled>‹</span>}{page<pageCount?<Link aria-label="Trang sau" href={url(page+1)}>›</Link>:<span aria-disabled>›</span>}</>}</div>}
    {error?<StateBlock tone="error" title={error}/>:!rows.length?<StateBlock tone="empty" title="Không tìm thấy kết quả nào"/>:<><div className={`${styles.tableWrap} ${styles.mealTableWrap}`}><StaffReportTable includePosition className={`${styles.table} ${styles.mealTable}`}><thead><tr><th rowSpan={2}>STT</th>{staffHeaders.map(([key, label]) => {
      const active = sorting?.sort === key;
      const order = sorting?.order === "asc" ? "desc" : "asc";
      return <th key={key} rowSpan={2} aria-sort={active ? sorting.order === "asc" ? "ascending" : "descending" : undefined}>
        <Link prefetch={false} className={styles.mealSort} href={url(1, { sort: key, order })}>{label}{active && <span aria-hidden="true">{sorting.order === "asc" ? " ↑" : " ↓"}</span>}</Link>
      </th>;
    })}{dates.map(date=><th data-pair={date<=today && mode!=="overtime"} data-weekday={date>today||mode==="overtime"?weekDay(date):undefined} className={`${styles.numeric} ${dayStyle(date)}`} key={date}>{weekDay(date)}</th>)}<th rowSpan={2}>Tổng</th><th rowSpan={2}>Công<br/>chuẩn</th></tr><tr>{dates.map(date=><th className={`${styles.numeric} ${dayStyle(date)}`} key={date}>{date.slice(8)}</th>)}</tr></thead><tbody>
    <tr><td></td><td></td><td></td><td></td><th title="Tổng các nhân sự trên trang hiện tại">Tổng công ăn theo ngày</th>{dates.map((date,i)=>{const values=rows.map(r=>r.cells[i]).filter(c=>c?.shown || (c && mode==="overtime"));const past=date<=today;return <td key={date} className={styles.numeric}>{past?<MealPair mode={mode} count={values.reduce((s,c)=>s+c.count,0)} value={values.some(c=>c.issue&&c.value===null)?null:round(values.reduce((s,c)=>s+(c.value??0),0))}/>:""}</td>;})}<td className={styles.numeric}><MealPair mode={mode} count={rows.reduce((s,r)=>s+r.count,0)} value={rows.some(r=>r.cells.some(c=>c.date<=today && c.issue && c.value===null))?null:round(rows.reduce((s,r)=>s+r.cells.reduce((sum,c)=>sum+(c.date<=today && (c.shown || mode==="overtime") ? c.value??0 : 0),0),0))}/></td></tr>
    {rows.map((row,i)=><tr key={row.id}><td>{(page-1)*(templateResult?.ok?templateResult.data.limit:company?.source==="api"?company.sheet.limit:50)+i+1}</td><td>{row.code}</td><td><Link prefetch={false} className={styles.mealLink} href={`/user?customMenu=employee-profile&employeeId=${encodeURIComponent(row.employeeId)}`}>{row.name}</Link></td>
      <td>{row.departmentId?<Link prefetch={false} className={styles.mealLink} href={url(1,sorting,{...organization,departmentId:row.departmentId})}>{row.department}</Link>:row.department}</td>
      <td>{row.positionId?<Link prefetch={false} className={styles.mealLink} href={url(1,sorting,{...organization,positionId:row.positionId})}>{row.position}</Link>:row.position==="--"?"":row.position}</td>{row.cells.map(cell=><td className={`${styles.numeric} ${dayStyle(cell.date)}`} key={cell.date} title={cell.issue??undefined}>{cell.shown?<MealPair blankShift={cell.blankShift} mode={mode} count={cell.count} value={cell.value} absent={cell.absent}/>:""}</td>)}<td className={styles.numeric}><MealPair mode={mode} count={row.count} value={row.total}/></td><td className={styles.numeric}>{row.standardUnits??"—"}</td></tr>)}</tbody></StaffReportTable></div>
    {rows.some(r=>r.cells.some(c=>c.issue&&c.value===null))&&<p className={styles.notice}>Ô —: dữ liệu chưa đủ hoặc công thức lỗi. Xem chi tiết khi di chuột; không cộng thiếu vào tổng.</p>}
    </>}
  </main></UserFrame>;
}

function MealPair({mode,count,value,absent=false,blankShift=false}:{blankShift?:boolean;mode:Mode;count:number;value:number|null;absent?:boolean}){
  const display = mealReportValue(mode,count,value);
  if(typeof display==="number")return <span className={styles.mealPair}>{display}</span>;
  return <span className={`${styles.mealPair}${absent?` ${styles.mealAbsent}`:""}`}>{count}<span className={styles.mealDivider}>|</span>{blankShift?"":value===null?"—":value}</span>;
}

async function loadMealPage(selected:string,month:string,page:number,q:string,filter:string,mode:Mode,sorting?:MealSorting,organization?:Organization){
  const templateResult=selected?await getMealTemplateReport(selected,month,page,q,filter,sorting,organization):null;
  const company=!selected?await getTimesheetData({month,page,q,filter,limit:100,...sorting,mealDepartmentId:organization?.departmentId,positionId:organization?.positionId}):null;
  let dates:string[]=[],rows:MealRow[]=[],pageCount=1,total=0,from="",to="",today="",error="",template:TemplateReport["template"]|undefined;
  if(templateResult?.ok){
    const data=templateResult.data;template=data.template;dates=data.dates;today=data.today;pageCount=data.pageCount;total=data.total;from=data.from;to=data.to;
    const formulas = template.formulaRows ?? [];
    const hasDailyMeal = formulas.some(f => f.scope === "DATES" && f.key === "CAL_MEALDAY");
    const hasSourceMeal = formulas.some(f => (f.scope === "SHIFTS" || f.scope === "OVERTIMES") && f.key === "CAL_MEALDAY");
    const hasMonthMeal = formulas.some(f => f.scope === "MONTH" && f.key === "CAL_MEALDAY");
    rows=data.items.map(row=>{
      const cells=mealCalendarCells(dates,row.cells.map(cell=>mealBoardCell(cell, mode, today, hasDailyMeal, hasSourceMeal)));
      const useMonth = mode !== "total" || hasMonthMeal || hasDailyMeal;
      const total = row.mealTotals && useMonth
        ? row.mealTotals[mode]
        : cells.some(c => c.issue && c.value === null)
          ? null
          : round(cells.reduce((sum, cell) => sum + (cell.shown ? cell.value ?? 0 : 0), 0));
      return {
        id: row.employee.id + (row.segment?.from ?? ""),
        employeeId: row.employee.id,
        code: row.employee.code,
        name: row.employee.fullName,
        departmentId: row.employee.department.id,
        positionId: row.employee.position?.id,
        department: row.employee.department.name,
        position: row.employee.position?.name ?? "--",
        cells,
        count: cells.reduce((sum, cell) => sum + (cell.shown ? cell.count : 0), 0),
        standardUnits: row.aggregates?.standardUnits ?? null,
        total,
      };
    });
  }else if(templateResult&&!templateResult.ok)error=templateResult.error;
  else if(company?.source==="api"){
    const sheet=company.sheet;dates=sheet.dates.map(x=>x.date);today=sheet.today;from=sheet.from;to=sheet.to;pageCount=sheet.pageCount;total=sheet.total;
    // Company board has no CAL_MEALDAY formula, so công ăn is 0; the worked-shift count still follows the day.
    rows=sheet.items.map(row=>{
      const cells=row.cells.map(cell=>{
        const recorded=!!cell.id&&cell.date<=sheet.today,planned=recorded&&cell.shiftCode?cell.shiftCode.split(" + ").length:0,overtime=recorded&&(cell.overtimeMinutes??0)>0?1:0;
        const shift=planned&&cell.workedMinutes>0?1:0;
        const shown=planned>0;
        return {date:cell.date,shown,count:mode==="overtime"?overtime:shift,value:shown?0:null,absent:cell.status==="absent"};
      });
      return {id:row.employee.id,employeeId:row.employee.id,code:row.employee.code,name:row.employee.fullName,departmentId:row.employee.department.id,positionId:row.employee.position?.id,department:row.employee.department.name,position:row.employee.position?.name??"--",standardUnits:row.totals.standardUnits,cells,count:cells.reduce((s,c)=>s+(c.shown?c.count:0),0),total:0};
    });
  }else if(company)error=company.error;
  return {templateResult,company,dates,rows,pageCount,total,from,to,today,error,template};
}
