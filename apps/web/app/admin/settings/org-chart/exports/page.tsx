import { MachineHistory } from "@/components/attendance/machine-tools";
import { UserFrame } from "@/components/user/user-frame";

// HR-09: files made by Export on the Phòng ban page, or the one just started with ?ids=.
export default async function DepartmentExportsPage({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const { ids } = await searchParams;
  return (
    <UserFrame activeModule="admin" title={ids ? "Danh sách file export (Chỉ giữ lại 1 tuần gần nhất)" : "Lịch sử export Phòng ban, chi nhánh"}>
      <MachineHistory key={ids} progress exportType="departments" job={ids} />
    </UserFrame>
  );
}
