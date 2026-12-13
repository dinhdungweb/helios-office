import {UserFrame} from "@/components/user/user-frame";
import {StateBlock} from "@/components/ui/primitives";
import {TemplateDetailContent} from "@/components/attendance/template-detail-content";
import {getAttendanceTemplate} from "@/lib/attendance-template-actions";
import {getCurrentSessionUserOrSignOut} from "@/lib/auth-user";
import css from "@/components/attendance/attendance-subreport.module.css";

export default async function AttendanceTemplateViewPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{tab?:string;page?:string;q?:string;sort?:string;order?:string;hide?:string}>}){
 const [{id},query,user]=await Promise.all([params,searchParams,getCurrentSessionUserOrSignOut()]);
 const template=await getAttendanceTemplate(id);
 if(!template.ok)return <UserFrame activeModule="attendance" sidebarItem="timesheet" title="Chi tiết bảng chấm công"><main className={css.page}><StateBlock tone="error" title={template.error}/></main></UserFrame>;
 return <UserFrame activeModule="attendance" sidebarItem="timesheet" title={template.data.name}>
   <TemplateDetailContent template={template} user={user} query={query}/>
 </UserFrame>;
}
