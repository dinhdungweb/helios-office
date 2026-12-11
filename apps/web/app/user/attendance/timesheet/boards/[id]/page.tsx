import {UserFrame} from "@/components/user/user-frame";
import {StateBlock} from "@/components/ui/primitives";
import {AttendanceTemplateView} from "@/components/attendance/attendance-template-view";
import {getAttendanceTemplate,getAttendanceTemplatePeople,attendanceTemplateHistory} from "@/lib/attendance-template-actions";
import {getCurrentSessionUserOrSignOut} from "@/lib/auth-user";
import css from "@/components/attendance/attendance-subreport.module.css";

export default async function AttendanceTemplateViewPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{tab?:string;page?:string;q?:string;sort?:string;order?:string;hide?:string}>}){
 const [{id},query,user]=await Promise.all([params,searchParams,getCurrentSessionUserOrSignOut()]);
 const template=await getAttendanceTemplate(id);
 if(!template.ok)return <UserFrame activeModule="attendance" sidebarItem="timesheet" title="Chi tiết bảng chấm công"><main className={css.page}><StateBlock tone="error" title={template.error}/></main></UserFrame>;
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const month=[template.data.effectiveFrom.slice(0,7),[today.slice(0,7),template.data.effectiveTo?.slice(0,7)??today.slice(0,7)].sort()[0]].sort()[1];
 const tab=query.tab==="formula"?"formula":"general";
 const sort=query.sort==="fullName"?"fullName":"code",order=query.order==="desc"?"desc":"asc";
 const [people,history]=await Promise.all([getAttendanceTemplatePeople(id,month,Math.max(1,Math.floor(Number(query.page)||1)),query.q??"",sort,order),tab==="general"?attendanceTemplateHistory(id,month):Promise.resolve(null)]);
 const systemAdmin=user?.account?.adminRole==="system_admin",canManage=systemAdmin||Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage"));
 const canEdit=canManage&&(systemAdmin||template.data.createdById===user?.account?.id);
 return <UserFrame activeModule="attendance" sidebarItem="timesheet" title={template.data.name}>{people.ok?<AttendanceTemplateView template={template.data} people={people.data} tab={tab} month={month} history={history?.ok?history.data.items:[]} historyError={history&&!history.ok?history.error:undefined} canEdit={canEdit} canManage={canManage}/>:<main className={css.page}><StateBlock tone="error" title={people.error}/></main>}</UserFrame>;
}
