import { notFound } from "next/navigation";
import { LeaveBalancesBoard } from "@/components/user/leave-balances-board";
import { RequestModuleTabs } from "@/components/user/request-module-tabs";
import { UserFrame } from "@/components/user/user-frame";
import { getBalanceList, getMyBalances, getRequestAccess } from "@/lib/request-api";

export type BalanceParams = { year?: string; q?: string; page?: string };

export async function LeaveBalancesScreen({ params, attendance = false }: { params?: BalanceParams; attendance?: boolean }) {
  const access = await getRequestAccess();
  if (attendance && !access.canViewBalances) notFound();

  const currentYear = Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" }).format(new Date()));
  const year = Number(params?.year) >= 2000 && Number(params?.year) <= 2100 ? Number(params?.year) : currentYear;
  const [mine, list] = await Promise.all([
    !attendance && access.hasProfile ? getMyBalances(year) : Promise.resolve(null),
    access.canViewBalances ? getBalanceList({ year, q: params?.q, page: Number(params?.page) || 1 }) : Promise.resolve(null)
  ]);

  return (
    <UserFrame activeModule={attendance ? "attendance" : "requests"} sidebarItem={attendance ? "leave" : undefined}
      showSearch={!attendance} title={attendance ? "Bảng tổng hợp phép" : "Quỹ phép"}>
      <LeaveBalancesBoard
        canAdjust={access.canManageLeave}
        list={list?.ok ? list.data : null}
        listError={list && !list.ok ? list.error : undefined}
        mine={mine?.ok ? mine.data.balances : []}
        mineError={!mine ? "Tài khoản chưa gắn hồ sơ nhân sự." : mine.ok ? undefined : mine.error}
        moduleTabs={attendance ? undefined : <RequestModuleTabs active="balances" />}
        path={attendance ? "/user/attendance/leave-balances" : "/user/requests/balances"}
        q={params?.q}
        showPersonal={!attendance}
        year={year}
      />
    </UserFrame>
  );
}
