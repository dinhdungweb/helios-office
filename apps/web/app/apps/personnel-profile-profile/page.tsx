import { PersonnelDirectoryBoard } from "@/components/user/personnel-directory-board";
import { UserFrame } from "@/components/user/user-frame";
import { getEmployeeDirectoryData, getEmployeeImportType } from "@/lib/employee-directory-api";

export default async function PersonnelProfileDirectoryPage({ searchParams }: {
  searchParams?: Promise<{ filter?: string }>;
}) {
  const filter = (await searchParams)?.filter;
  const initialFilter = filter === "active" || filter === "new" || filter === "resigned" ? filter : "all";
  const [data, importType] = await Promise.all([getEmployeeDirectoryData(), getEmployeeImportType()]);

  return (
    <UserFrame activeModule="hcns-employees" showSearch title="Danh sách nhân sự">
      <PersonnelDirectoryBoard key={initialFilter} data={data} importType={importType} initialFilter={initialFilter} />
    </UserFrame>
  );
}
