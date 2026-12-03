import { LeaveBalancesScreen, type BalanceParams } from "@/components/user/leave-balances-screen";

export default async function LeaveBalancesPage({ searchParams }: { searchParams?: Promise<BalanceParams> }) {
  return <LeaveBalancesScreen params={await searchParams} />;
}
