import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PayrollDecimal } from "./payroll-expression";
import { payrollSystemKeys, PIECEWORK_AMOUNT } from "./payroll-system-keys";
import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";

export { PIECEWORK_AMOUNT };

export type WorkRange = { from: string; to: string };

export function usesPiecework(columns: PayrollPreviewColumnDto[]) {
  return payrollSystemKeys(columns).has(PIECEWORK_AMOUNT);
}

export function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function validWorkDate(value: string) {
  const date = new Date(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(date.getTime()) && dayKey(date) === value;
}

export function pieceworkValue(quantity: Prisma.Decimal, unitPrice: Prisma.Decimal) {
  return new PayrollDecimal(quantity).times(unitPrice);
}

export async function pieceworkTotals(tx: Prisma.TransactionClient, cycleId: string, employeeId: string, ranges: WorkRange[]) {
  const entries = await tx.payrollPiecework.findMany({
    where: { cycleId, employeeId }, select: { workDate: true, quantity: true, unitPrice: true }
  });
  const values = ranges.map(() => new PayrollDecimal(0));
  for (const entry of entries) {
    const date = dayKey(entry.workDate);
    const index = ranges.findIndex(({ from, to }) => from <= date && to >= date);
    if (index === -1) throw new BadRequestException("Các giai đoạn tính lương phải bao gồm mọi ngày đã nhập sản lượng.");
    values[index] = values[index].plus(pieceworkValue(entry.quantity, entry.unitPrice));
  }
  if (values.some((value) => value.gte("1e20"))) throw new BadRequestException("Tổng tiền sản lượng vượt giới hạn tính lương.");
  return values.map((value) => value.toFixed());
}

export function calculationWorkRanges(segments: { from?: string; to?: string }[], period: WorkRange) {
  if (segments.length === 1) return [period];
  const ranges = segments.map(({ from, to }) => {
    if (!from || !to || !validWorkDate(from) || !validWorkDate(to) || from > to || from < period.from || to > period.to) {
      throw new BadRequestException("Nhập ngày bắt đầu và kết thúc từng giai đoạn trong khoảng của kỳ lương.");
    }
    return { from, to };
  });
  const byDate = [...ranges].sort((a, b) => a.from.localeCompare(b.from));
  if (byDate.some((range, index) => index > 0 && byDate[index - 1].to >= range.from)) {
    throw new BadRequestException("Các giai đoạn tính lương không được trùng ngày.");
  }
  return ranges;
}
