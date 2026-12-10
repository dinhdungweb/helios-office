import { ForbiddenException } from "@nestjs/common";
import { AttendancePeriodStatus } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";

// AT-46: 1Office "Thời gian tối đa cho phép nhân sự xem bảng chấm công cá nhân đã chốt".
// limit 0 = Tất cả (locked or not). limit N = only locked months among the N months before the current one.

function monthIndex(month: string) {
  const [year, value] = month.split("-").map(Number);
  return year * 12 + value - 1;
}

// Every YYYY-MM touched by the date range from..to (YYYY-MM-DD).
export function monthsBetween(from: string, to: string) {
  const months: string[] = [];
  for (let index = monthIndex(from.slice(0, 7)); index <= monthIndex(to.slice(0, 7)); index++) {
    months.push(`${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`);
  }
  return months;
}

export function personalMonthViewable(month: string, currentMonth: string, limit: number, locked: boolean) {
  if (!limit) return true;
  const back = monthIndex(currentMonth) - monthIndex(month);
  return locked && back >= 1 && back <= limit;
}

export async function assertPersonalMonthsViewable(prisma: Pick<PrismaService, "attendancePeriod">, limit: number, months: string[], currentMonth: string) {
  if (!limit) return;
  const periods = await prisma.attendancePeriod.findMany({ where: { month: { in: months } }, select: { month: true, status: true } });
  const locked = new Set(periods.filter((period) => period.status === AttendancePeriodStatus.locked).map((period) => period.month));
  if (months.some((month) => !personalMonthViewable(month, currentMonth, limit, locked.has(month)))) {
    throw new ForbiddenException(`Bạn chỉ được xem bảng chấm công cá nhân đã chốt của ${limit} tháng gần nhất trước tháng hiện tại.`);
  }
}
