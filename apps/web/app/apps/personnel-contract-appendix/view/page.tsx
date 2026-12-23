import { ContractWorkspace } from "@/components/user/contract-workspace";
import { ContractDenied } from "@/components/user/contract-denied";

export default async function AppendixPage({
  searchParams
}: {
  searchParams: Promise<{ parent?: string; ID?: string }>;
}) {
  const { parent, ID } = await searchParams;
  if (typeof parent !== "string" || typeof ID !== "string" || !parent || !ID) return <ContractDenied />;
  return <ContractWorkspace contractId={parent} appendixId={ID} />;
}
