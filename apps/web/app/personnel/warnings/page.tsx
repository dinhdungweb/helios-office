import { ContractDirectory } from "@/app-views/contract-directory";
export default async function PersonnelWarningsPage({
  searchParams
}: {
  searchParams: Promise<{ wid?: string; q?: string; view?: string; preview?: string }>;
}) {
  const { wid, q, view, preview } = await searchParams;
  return <ContractDirectory params={{ q, view, preview }} warningId={wid || ""} />;
}
