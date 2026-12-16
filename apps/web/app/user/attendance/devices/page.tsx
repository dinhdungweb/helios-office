import {MachineHistory} from "@/components/attendance/machine-tools";
import { redirect } from "next/navigation";
import { AttendanceDevicesBoard } from "@/components/attendance/attendance-devices-board";
import { AttendanceMachineCreateButton } from "@/components/attendance/attendance-device-editor";
import { AttendanceDeviceSearch } from "@/components/attendance/attendance-machine-list";
import styles from "@/components/attendance/attendance-machines.module.css";
import { UserFrame } from "@/components/user/user-frame";
import { getDeviceBoardData, type DeviceView } from "@/lib/attendance-device-api";
import { getDeviceAccess } from "@/lib/attendance-module";

type DevicesPageProps = {
  searchParams?: Promise<{ history?: string; job?: string; edit?: string; view?: string; from?: string; to?: string; deviceId?: string; q?: string; status?: string; page?: string; kind?: string; sort?: string; order?: string; filter?: string }>;
};

// "Công → Máy chấm công" (AT-19/20/21): machines, sync errors and raw punches; each part shows
// only with the permission its API needs.
export default async function AttendanceDevicesPage({ searchParams }: DevicesPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const access = await getDeviceAccess();
  if (!access.logs) redirect("/user/attendance");

  if (access.devices && (params?.history === "1" || params?.history === "progress")) {
    const progress = params.history === "progress";
    return (
      <UserFrame activeModule="attendance" sidebarItem="devices"
        title={progress ? "Danh sách file export (Chỉ giữ lại 1 tuần gần nhất)" : "Lịch sử export Máy chấm công"}
        moduleQuickCreateKeys={[]}>
        <main className={styles.page}><MachineHistory key={params.history + (params.job ?? "")} progress={progress} job={progress ? params.job : undefined} exportType={progress ? "attendance-devices" : undefined} /></main>
      </UserFrame>
    );
  }

  const allowed: DeviceView[] = [...(access.devices ? ["devices" as const] : []), ...(access.errors ? ["errors" as const] : []), "logs"];
  const view = allowed.includes(params?.view as DeviceView) ? (params?.view as DeviceView) : allowed[0];
  const filters = { filter: params?.filter ?? "", from: params?.from ?? "", to: params?.to ?? "", deviceId: params?.deviceId ?? "", q: params?.q ?? "", status: params?.status ?? "" };
  const data = await getDeviceBoardData(view, access, { ...filters, page: Math.max(1, Number(params?.page) || 1) });

  return (
    <UserFrame activeModule="attendance" sidebarItem="devices" title={view === "devices" ? "Danh sách máy chấm công" : view === "logs" ? "Dữ liệu chấm công" : "Lỗi đồng bộ"} quickCreateAction={access.devices ? <AttendanceMachineCreateButton /> : undefined} moduleQuickCreateKeys={[]} search={view === "devices" ? <AttendanceDeviceSearch key={`${filters.q}-${filters.filter}`} options={data.source === "api" ? data.filterOptions : {creators:[],employees:[]}} /> : undefined}>
      <main className={styles.page} aria-label="Máy chấm công">
        <AttendanceDevicesBoard access={access} data={data} filters={filters} key={`${params?.edit}-${filters.filter}-${view}-${filters.q}-${filters.status}-${params?.kind}-${params?.sort}-${params?.order}-${params?.page}`} />
      </main>
    </UserFrame>
  );
}
