import { PersonnelCategoryImportPage } from "@/components/admin/personnel-category-import-page";
export default function ReceiptTypeImportPage({
  searchParams,
}: {
  searchParams: Promise<{ history?: string; job?: string }>;
}) {
  return (
    <PersonnelCategoryImportPage kind="receives" activeItem="employee-receipts" searchParams={searchParams} />
  );
}
