import { notFound } from "next/navigation";
import { DepartmentCatalogDetail } from "@/components/admin/department-catalog-detail";
import { StateBlock } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getDepartmentCatalog } from "@/lib/org-chart-api";

// HR-09: "Chi tiết" of a Khối nghiệp vụ or a Loại phòng ban.
export default async function DepartmentCatalogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const loaded = await getDepartmentCatalog(decodeURIComponent(id));
  if ("item" in loaded && !loaded.item) notFound();
  const item = "item" in loaded ? loaded.item : null;
  return (
    <UserFrame activeModule="admin" title={item?.name ?? "Phòng ban"}>
      {item ? <DepartmentCatalogDetail key={item.id} item={item} />
        : <StateBlock tone="error" title="Không mở được trang chi tiết">Không kết nối được máy chủ, hãy tải lại trang.</StateBlock>}
    </UserFrame>
  );
}
