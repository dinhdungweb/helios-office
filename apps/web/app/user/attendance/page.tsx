import {AttendancePersonalPage} from "@/components/attendance/attendance-personal-page";
export default async function UserAttendancePage({searchParams}:{searchParams?:Promise<{month?:string;template?:string}>}){
 const params=searchParams?await searchParams:undefined;
 return <AttendancePersonalPage month={params?.month} template={params?.template}/>;
}
