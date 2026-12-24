import { getContractTemplates } from "@/lib/contract-templates-api";
import { contractPageAllowed } from "@/lib/contract-page-rules";
import { ContractDenied } from "@/components/user/contract-denied";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getQuickCreateMenuKeys } from "@/lib/quick-create";
import { Plus, MagnifyingGlass } from "@/lib/icons";
import css from "@/components/user/contracts.module.css";
import Link from "next/link";
import { isContractActive, isContractExpiring } from "@/lib/dashboard-filters";
import { ContractWorkspace } from "@/components/user/contract-workspace";
import { PersonnelContractDirectoryBoard } from "@/components/user/personnel-contract-directory-board";
import { UserFrame } from "@/components/user/user-frame";
import { getContractDirectoryOptions, getContractTransferTypes, getPersonnelContractDirectoryData } from "@/lib/personnel-contract-directory-api";

export default async function PersonnelContractDirectoryPage({
  searchParams
}: {
  searchParams?: Promise<{ filter?: string; q?: string; view?: string; preview?: string; tab?: string }>;
}) {
  const params = await searchParams;
  const input = params?.filter;
  const query = params?.q?.trim() ?? "";
  const session = await getCurrentSessionUserOrSignOut();
  if (!contractPageAllowed(session?.account)) return <ContractDenied />;
  const create = getQuickCreateMenuKeys("personnel", session?.account).includes("hcns-contracts");
  const filter = input === "active" || input === "expiring" ? input : undefined;
  const selection =
    filter === "expiring"
      ? { label: "Hợp đồng hết hạn trong 45 ngày tới", matches: isContractExpiring }
      : filter === "active"
        ? { label: "Hợp đồng còn hiệu lực", matches: isContractActive }
        : null;
  const [data, { importType, canExport }, options, templates] = await Promise.all([getPersonnelContractDirectoryData(), getContractTransferTypes(), getContractDirectoryOptions(), getContractTemplates()]);

  const view = params?.view === "split" || params?.view === "slide" ? params.view : "default";
  const tab = params?.tab === "ended" || params?.tab === "type" ? params.tab : "all";
  const contracts = selection ? data.contracts.filter((row) => selection.matches(row)) : data.contracts;
  const previewId = view !== "default" && contracts.some((row) => row.id === params?.preview) ? params?.preview : undefined;
  return (
    <UserFrame
      activeModule="hcns-contracts"
      title="Loại hợp đồng"
      quickCreateAction={
        create ? (
          <Link href="/apps/personnel-contract-contract/add" className={css.create} aria-label="Tạo mới hợp đồng">
            <Plus size={16} />
          </Link>
        ) : (
          <></>
        )
      }
      search={
        <form className="user-top-search" role="search" action="/apps/personnel-contract-contract">
          <MagnifyingGlass size={17} />
          <input name="q" type="search" aria-label="Tìm kiếm hợp đồng" placeholder="Tìm kiếm" defaultValue={query} />
          {view !== "default" && <input type="hidden" name="view" value={view} />}
          {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
          {filter && <input type="hidden" name="filter" value={filter} />}
          {query && (
            <Link href="/apps/personnel-contract-contract" aria-label="Bỏ tìm kiếm">
              ×
            </Link>
          )}
        </form>
      }
    >
      {selection ? (
        <section className="account-api-banner" aria-label="Bộ lọc hợp đồng">
          <strong>{selection.label}</strong>
          <Link href="/apps/personnel-contract-contract">Bỏ lọc</Link>
        </section>
      ) : null}
      <PersonnelContractDirectoryBoard
        templateOptions={templates.items.map(({id,name,status,signing,contractType,target,requiresSalary}) =>
          ({id,name,status,signing,contractType,target,requiresSalary}))}
        templateError={templates.error}
        options={options}
        key={query + (selection?.label ?? "all") + JSON.stringify(options.components.map(c=>c.id))}
        query={query}
        data={{ ...data, contracts }}
        accountKey={session!.account!.id}
        initialTab={tab}
        view={view}
        previewId={previewId}
        preview={previewId && <ContractWorkspace contractId={previewId} embedded />}
        canExport={canExport}
        filter={filter}
        importType={importType}
      />
    </UserFrame>
  );
}
