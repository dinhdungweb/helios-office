import { MachineHistory } from "@/components/attendance/machine-tools";
import { UserFrame } from "@/components/user/user-frame";

const titles: Record<string, string> = { departments: "Phòng ban, chi nhánh", "department-units": "Khối nghiệp vụ", "department-types": "Loại phòng ban" };

// HR-09: files made by Export on one tab of the Phòng ban page, or the one just started with ?ids=.
export default async function DepartmentExportsPage({ searchParams }: { searchParams: Promise<{ ids?: string; type?: string }> }) {
  const { ids, type: requested = "" } = await searchParams;
  const type = Object.hasOwn(titles, requested) ? requested : "departments";
  return (
    <UserFrame activeModule="admin" title={ids ? "Danh sách file export (Chỉ giữ lại 1 tuần gần nhất)" : `Lịch sử export ${titles[type]}`}>
      <MachineHistory key={type + ids} progress exportType={type} job={ids} />
    </UserFrame>
  );
}
