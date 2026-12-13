import { SharedAttendancePage } from "@/components/attendance/shared-attendance-page";
import {AttendancePersonalPage} from "@/components/attendance/attendance-personal-page";
export default async function UserAttendancePage({searchParams}:{searchParams?:Promise<{month?:string;template?:string;"view-list"?:string}>}){
 const params=searchParams?await searchParams:undefined;
 if(params?.["view-list"]==="1")return <SharedAttendancePage requested={params.month}/>;
 return <AttendancePersonalPage month={params?.month} template={params?.template}/>;
}
