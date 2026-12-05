import { redirect } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { AttendanceMachineImport } from "@/components/attendance/attendance-machine-import";
import { AttendanceMachineCreateButton } from "@/components/attendance/attendance-device-editor";
import { getDeviceAccess } from "@/lib/attendance-module";
import { UploadSimple } from "@/lib/icons";
import styles from "@/components/attendance/attendance-machines.module.css";
export default async function ImportAttendanceDevicesPage() {
  if (!(await getDeviceAccess()).devices) redirect("/user/attendance");
  return <UserFrame activeModule="attendance" sidebarItem="devices" title="" quickCreateAction={<AttendanceMachineCreateButton/>} moduleQuickCreateKeys={[]}><main className={styles.importShell}><header className={styles.importHeading}><span>Import máy chấm công</span><span><UploadSimple size={15}/>Import</span></header><AttendanceMachineImport/></main></UserFrame>;
}
