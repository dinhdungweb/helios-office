import css from "@/components/user/contract-catalog.module.css";
import { ContractTemplateCatalog } from "@/components/user/contract-template-catalog";
import { UserFrame } from "@/components/user/user-frame";
import { getContractTemplates } from "@/lib/contract-templates-api";
import { getContractTypes, getPersonnelContractDirectoryData } from "@/lib/personnel-contract-directory-api";
import { StateBlock } from "@/components/ui/primitives";

export default async function ContractTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; ID?: string; obj?: string }>;
}) {
  const [query, data] = await Promise.all([searchParams, getContractTemplates(true)]);
  const [types, records] = data.canManage
    ? await Promise.all([getContractTypes(), getPersonnelContractDirectoryData()])
    : [[], { contracts: [] }];
  return (
    <UserFrame
      activeModule="hcns-contracts"
      title={<span id="ct-title" />}
      quickCreateAction={<span id="ct-plus" />}
      search={<div className={css.searchSlot} id="ct-search" />}
    >
      {data.canManage ? (
        <ContractTemplateCatalog
          data={data}
          types={types}
          query={query.q ?? ""}
          initialId={query.ID}
          initialTarget={query.obj}
          contracts={records.contracts.map((r) => ({
            id: r.id,
            name: r.employeeName + " · " + r.code,
            type: r.extra.contractType.id,
          }))}
        />
      ) : (
        <StateBlock title={data.error || "Bạn không có quyền quản lý biểu mẫu."} />
      )}
    </UserFrame>
  );
}
