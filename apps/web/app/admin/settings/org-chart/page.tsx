import { DepartmentCanvasBoard } from "@/components/admin/department-canvas-board";
import { DepartmentDirectoryBoard } from "@/components/admin/department-directory-board";
import { DepartmentPageTitle } from "@/components/admin/department-page-title";
import { DaysOffSearch } from "@/components/attendance/days-off-search";
import { UserFrame } from "@/components/user/user-frame";
import { PERMISSION_STRUCTURES } from "@/lib/department-directory";
import { getOrgChartData, type CatalogKind } from "@/lib/org-chart-api";

type OrgChartSettingsPageProps = {
  searchParams?: Promise<{
    view?: string | string[];
    q?: string | string[];
  }>;
};

function firstParam(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OrgChartSettingsPage({ searchParams }: OrgChartSettingsPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const isChartView = firstParam(params?.view) === "chart";
  const data = await getOrgChartData();

  const labels = (wanted: CatalogKind) => [...new Set(data.catalogs.filter(({ kind }) => kind === wanted).map(({ name }) => name))];
  // The chart shows the whole company, so only the list has the search box.
  const search = isChartView ? undefined : <DaysOffSearch storage="departments" q={firstParam(params?.q)} fields={[
    { key: "managementUnit", title: "Đơn vị quản lý", options: ["Có", "Không"] },
    { key: "end", title: "Ngày tạo" },
    { key: "parent", title: "Phòng ban cha", options: data.departments.map(({ parentName }) => parentName ?? "") },
    { key: "businessUnit", title: "Khối nghiệp vụ", options: labels("businessUnit") },
    { key: "departmentType", title: "Loại phòng ban", options: labels("departmentType") },
    { key: "permissionStructure", title: "Cấu trúc quyền", options: Object.values(PERMISSION_STRUCTURES) }
  ]} />;

  return (
    <UserFrame activeModule="admin" search={search} title={isChartView ? "Danh sách phòng ban" : <DepartmentPageTitle />}>
      {isChartView ? <DepartmentCanvasBoard data={data} /> : <DepartmentDirectoryBoard data={data} />}
    </UserFrame>
  );
}
