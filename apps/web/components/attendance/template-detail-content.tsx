import {StateBlock} from "@/components/ui/primitives";
import {AttendanceTemplateView} from "@/components/attendance/attendance-template-view";
import {getAttendanceTemplate,getAttendanceTemplatePeople,attendanceTemplateHistory} from "@/lib/attendance-template-actions";
import {getCurrentSessionUserOrSignOut} from "@/lib/auth-user";
import css from "@/components/attendance/attendance-subreport.module.css";

type DetailQuery = {tab?:string;page?:string;q?:string;sort?:string;order?:string};
export async function TemplateDetailContent({template,query,user,embedded=false}:{
  template: Extract<Awaited<ReturnType<typeof getAttendanceTemplate>>, {ok:true}>;
  query: DetailQuery;
  user: Awaited<ReturnType<typeof getCurrentSessionUserOrSignOut>>;
  embedded?: boolean;
}){
 const id=template.data.id;
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const month=[template.data.effectiveFrom.slice(0,7),[today.slice(0,7),template.data.effectiveTo?.slice(0,7)??today.slice(0,7)].sort()[0]].sort()[1];
 const tab=query.tab==="formula"?"formula":"general";
 const sort=query.sort==="fullName"?"fullName":"code",order=query.order==="desc"?"desc":"asc";
 const [people,history]=await Promise.all([getAttendanceTemplatePeople(id,month,Math.max(1,Math.floor(Number(query.page)||1)),query.q??"",sort,order),tab==="general"?attendanceTemplateHistory(id,month):Promise.resolve(null)]);
 const systemAdmin=user?.account?.adminRole==="system_admin",canManage=systemAdmin||Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage"));
 const canEdit=canManage&&(systemAdmin||template.data.createdById===user?.account?.id);
 return people.ok?<AttendanceTemplateView embedded={embedded} template={template.data} people={people.data} tab={tab} month={month} history={history?.ok?history.data.items:[]} historyError={history&&!history.ok?history.error:undefined} canEdit={canEdit} canManage={canManage}/>:<section className={css.page}><StateBlock tone="error" title={people.error}/></section>;
}
