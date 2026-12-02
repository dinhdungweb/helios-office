import Link from "next/link";
import { isContractActive, isContractExpiring } from "@/lib/dashboard-filters";
import { PersonnelContractDirectoryBoard } from "@/components/user/personnel-contract-directory-board";
import { UserFrame } from "@/components/user/user-frame";
import { getContractTransferTypes, getPersonnelContractDirectoryData } from "@/lib/personnel-contract-directory-api";

export default async function PersonnelContractDirectoryPage({ searchParams }: { searchParams?: Promise<{ filter?: string }> }) {
  const input = (await searchParams)?.filter;
  const filter = input === "active" || input === "expiring" ? input : undefined;
  const selection = filter === "expiring"
    ? { label: "Hợp đồng hết hạn trong 45 ngày tới", matches: isContractExpiring }
    : filter === "active"
      ? { label: "Hợp đồng còn hiệu lực", matches: isContractActive }
      : null;
  const [data, { importType, canExport }] = await Promise.all([getPersonnelContractDirectoryData(), getContractTransferTypes()]);

  return (
    <UserFrame activeModule="hcns-contracts" showSearch title="Hợp đồng lao động">
      {selection ? (
        <section className="account-api-banner" aria-label="Bộ lọc hợp đồng">
          <strong>{selection.label}</strong>
          <Link href="/apps/personnel-contract-contract">Bỏ lọc</Link>
        </section>
      ) : null}
      <PersonnelContractDirectoryBoard
        key={selection?.label ?? "all"}
        data={selection ? { ...data, contracts: data.contracts.filter((contract) => selection.matches(contract)) } : data}
        canExport={canExport}
        filter={filter}
        importType={importType}
      />
    </UserFrame>
  );
}
