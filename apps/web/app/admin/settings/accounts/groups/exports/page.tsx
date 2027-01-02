import { MachineHistory } from "@/components/attendance/machine-tools";
import { UserFrame } from "@/components/user/user-frame";

// AU-08: files made by Export on the group list, or the one just started with ?ids=.
export default async function UserGroupExportsPage({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const { ids } = await searchParams;
  return (
    <UserFrame activeModule="admin" title={ids ? "Danh sách file export (Chỉ giữ lại 1 tuần gần nhất)" : "Lịch sử export Nhóm người dùng"}>
      <MachineHistory key={ids} progress exportType="user-groups" job={ids} />
    </UserFrame>
  );
}
