import { WarningPage } from "@/components/workflows/warning-page";
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return <WarningPage mode="list" params={await searchParams} />;
}
