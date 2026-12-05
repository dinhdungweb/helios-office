import { AttendanceDeviceSearch } from "@/components/attendance/attendance-machine-search";
import { redirect } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { AttendanceDeviceEditor, AttendanceMachineCreateButton } from "@/components/attendance/attendance-device-editor";
import { StateBlock } from "@/components/ui/primitives";
import styles from "@/components/attendance/attendance-machines.module.css";
import { getDeviceAccess } from "@/lib/attendance-module";
import { getDeviceBoardData } from "@/lib/attendance-device-api";
export default async function NewAttendanceDevicePage() {
  const access = await getDeviceAccess();
  if (!access.devices) redirect("/user/attendance");
  const data = await getDeviceBoardData("devices", access, {});
  return <UserFrame activeModule="attendance" sidebarItem="devices" title="Thêm mới máy chấm công" quickCreateAction={<AttendanceMachineCreateButton />} moduleQuickCreateKeys={[]} search={<AttendanceDeviceSearch options={data.source === "api" ? data.filterOptions : {creators:[],employees:[]}} />}><main className={styles.page}>{data.source === "api" ? <AttendanceDeviceEditor workplaces={data.workplaces} /> : <StateBlock tone="error" title="Chưa tải được dữ liệu">{data.error}</StateBlock>}</main></UserFrame>;
}
