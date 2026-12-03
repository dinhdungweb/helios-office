import { LeaveBalancesScreen, type BalanceParams } from "@/components/user/leave-balances-screen";

export default async function AttendanceLeaveBalancesPage({ searchParams }: { searchParams?: Promise<BalanceParams> }) {
  return <LeaveBalancesScreen attendance params={await searchParams} />;
}
