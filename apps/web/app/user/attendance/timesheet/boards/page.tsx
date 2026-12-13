import {TemplateDetailContent} from "@/components/attendance/template-detail-content";
import {TemplateListSearch} from "@/components/attendance/template-list-search";
import {AttendancePageSearch} from "@/components/attendance/attendance-page-search";
import heading from "@/components/attendance/timesheet.module.css";
import {UserFrame} from "@/components/user/user-frame";
import {StateBlock} from "@/components/ui/primitives";
import styles from "@/components/attendance/attendance-subreport.module.css";
import {AttendanceTemplateBoard} from "@/components/attendance/attendance-template-board";
import {AttendanceTemplateReport} from "@/components/attendance/attendance-template-report";
import {listAttendanceTemplates,attendanceTemplateOptions,getAttendanceTemplateReport,getAttendanceTemplate} from "@/lib/attendance-template-actions";
import {getCurrentSessionUserOrSignOut} from "@/lib/auth-user";
import {resolveAttendanceMonth} from "@/lib/attendance-api";

export default async function AttendanceBoardsPage({searchParams}:{searchParams:Promise<{month?:string;status?:string;q?:string;page?:string;template?:string;new?:string;edit?:string;copy?:string;tab?:string;sort?:string;order?:string;hide?:string;subjectMode?:string;templateSearch?:string;ctab?:string;filter?:string;view?:string;preview?:string;detail_tab?:string;detail_page?:string;detail_sort?:string;detail_order?:string}>}){
  const params=await searchParams,month=resolveAttendanceMonth(params.month),page=Math.max(1,Math.floor(Number(params.page)||1)),q=params.q??"";
  if(params.template){
    const [report,templates,user]=await Promise.all([getAttendanceTemplateReport(params.template,month,page,q),listAttendanceTemplates("active",params.templateSearch??"",1),getCurrentSessionUserOrSignOut()]);
    const systemAdmin=user?.account?.adminRole==="system_admin";
    const canEdit=report.ok&&(systemAdmin||Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage")&&report.data.template.createdById===user?.account?.id));
    const canLock=report.ok&&(systemAdmin||Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-period.lock")&&report.data.template.createdById===user?.account?.id));
    const canImport=report.ok&&(systemAdmin||Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance.manage")&&report.data.template.createdById===user?.account?.id));
    const templateOptions=[...(templates.ok?templates.data.items:[]),...(report.ok&&(!templates.ok||!templates.data.items.some(t=>t.id===report.data.template.id))?[report.data.template]:[])].map(t=>({id:t.id,name:t.name}));
    return <UserFrame activeModule="attendance" sidebarItem="timesheet" title={report.ok?<span className={heading.heading}>{`${report.data.template.name} từ ${report.data.from.split("-").reverse().join("/")} đến ${report.data.to.split("-").reverse().join("/")}`}<small>Tiến trình tính công: {report.data.progress??100}%</small></span>:"Bảng chấm công"} search={<AttendancePageSearch q={q} hidden={{template:params.template,month,...(params.tab==="detail"?{tab:"detail"}:{})}}/>}>{report.ok?<AttendanceTemplateReport data={report.data} month={month} q={q} detail={params.tab==="detail"} options={templateOptions} templateSearch={params.templateSearch??""} canEdit={canEdit} canLock={canLock} canImport={canImport}/>:<main className={styles.page}><StateBlock tone="error" title={report.error}/></main>}</UserFrame>;
  }
  const status=["active","inactive","all"].includes(params.status??"")?params.status!:"active";
  const user=await getCurrentSessionUserOrSignOut(),systemAdmin=user?.account?.adminRole==="system_admin";
  const canManage=systemAdmin||Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage"));
  const sourceId=params.edit??params.copy;
  const sort=["name","subjectMode","fromDay","effectiveFrom","active","createdAt"].includes(params.sort??"")?params.sort:undefined;
  const order=params.order==="asc"?"asc" as const:"desc" as const;
  const subjectMode=["list","criteria"].includes(params.subjectMode??"")?params.subjectMode:undefined;
  const filters={sort,order,subjectMode,filter:params.filter};
  const previewId = !sourceId && !params.new && (params.view==="split" || params.view==="slide") ? params.preview : undefined;
  const [data,options,source,preview]=await Promise.all([listAttendanceTemplates(status,q,page,filters),canManage?attendanceTemplateOptions():Promise.resolve(null),sourceId?getAttendanceTemplate(sourceId):Promise.resolve(null),previewId?getAttendanceTemplate(previewId):Promise.resolve(null)]);
  const panel = preview?.ok ? <TemplateDetailContent key={preview.data.id} template={preview} user={user} embedded
    query={{tab:params.detail_tab,page:params.detail_page,sort:params.detail_sort,order:params.detail_order}}/>
    : preview ? <StateBlock tone="error" title={preview.error}/> : null;
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const title=params.new==="1"||params.copy?"Thêm mới bảng chấm công":params.edit?"Sửa bảng chấm công":"Danh sách bảng chấm công";
  const error=!data.ok?data.error:options&&!options.ok?options.error:source&&!source.ok?source.error:params.edit&&(!canManage||(source?.ok&&!systemAdmin&&source.data.createdById!==user?.account?.id))?"Bạn không có quyền sửa mẫu bảng chấm công này.":null;
  return <UserFrame activeModule="attendance" sidebarItem="timesheet" title={title} search={sourceId||params.new==="1"?<AttendancePageSearch q={q} hidden={{status}}/>:<TemplateListSearch key={JSON.stringify({q,status,subjectMode,sort,order,hide:params.hide,view:params.view,ctab:params.ctab,filter:params.filter})} q={q} hidden={{status,...(params.ctab?{ctab:params.ctab}:{}),...(params.filter?{filter:params.filter}:{}),...(params.view?{view:params.view}:{}),...(sort?{sort,order}:{}),...(params.hide?{hide:params.hide}:{})}} subjectMode={subjectMode??""}/>}>{!error&&data.ok?<AttendanceTemplateBoard panel={panel} key={JSON.stringify({status,q,page,ctab:params.ctab,filter:params.filter,sort,order,subjectMode,new:params.new,edit:params.edit,copy:params.copy})} initialTemplate={source?.ok?source.data:undefined} copyMode={Boolean(params.copy)} initialEdit={params.edit} initialCreate={params.new==="1"} data={data.data} options={options?.ok?options.data:null} accountId={user?.account?.id??""} systemAdmin={systemAdmin} status={status} q={q} today={today}/>:<main className={styles.page}><StateBlock tone="error" title={error??"Không tải được dữ liệu"}/></main>}</UserFrame>;
}
