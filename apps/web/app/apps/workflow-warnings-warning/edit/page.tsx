import { WarningPage } from "@/components/workflows/warning-page";
export default async function Page({ searchParams }: { searchParams: Promise<{ ID?: string }> }) {
  return <WarningPage mode="edit" params={await searchParams} />;
}
