import { PersonnelSettingsWorkspaceShell } from "@/components/admin/personnel-settings-workspace-shell";
import { ContractTemplateCatalog } from "@/components/user/contract-template-catalog";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUser } from "@/lib/auth-user";
import { getContractTemplates } from "@/lib/contract-templates-api";
import { getContractTypes } from "@/lib/personnel-contract-directory-api";

const CONTRACTS = "/apps/personnel-contract-contract";
const TEMPLATES = `${CONTRACTS}/templates`;

export default async function ContractTemplatesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [{ q }, data, types, user] = await Promise.all([
    searchParams, getContractTemplates(true), getContractTypes(), getCurrentSessionUser()
  ]);
  const query = typeof q === "string" ? q : "";
  const needle = query.trim().toLocaleLowerCase("vi");
  const visible = needle ? { ...data, items: data.items.filter((item) => item.name.toLocaleLowerCase("vi").includes(needle)) } : data;
  const catalog = <ContractTemplateCatalog data={visible} types={types} query={needle} />;

  if (user?.account?.adminRole === "system_admin") {
    return (
      <PersonnelSettingsWorkspaceShell activeItem="contract-templates" backHref={CONTRACTS} searchAction={TEMPLATES} searchDefaultValue={query}>
        {catalog}
      </PersonnelSettingsWorkspaceShell>
    );
  }

  return (
    <UserFrame activeModule="hcns-contracts" title="Mẫu hợp đồng">
      <main className="personnel-contract-page" aria-label="Mẫu hợp đồng">{catalog}</main>
    </UserFrame>
  );
}
