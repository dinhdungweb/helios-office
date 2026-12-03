import { Prisma } from "@prisma/client";
import { calculationWorkRanges, pieceworkTotals } from "./payroll-piecework";

const period = { from: "2026-12-01", to: "2026-12-31" };
const first = { from: period.from, to: "2026-12-15" };
const second = { from: "2026-12-16", to: period.to };

function database(entries: { date: string; quantity: string; rate: string }[]) {
  const findMany = jest.fn().mockResolvedValue(entries.map(({ date, quantity, rate }) => ({
    workDate: new Date(date), quantity: new Prisma.Decimal(quantity), unitPrice: new Prisma.Decimal(rate)
  })));
  return { payrollPiecework: { findMany } } as unknown as Prisma.TransactionClient;
}

it("sums decimal piecework earnings in the matching salary segments", async () => {
  const tx = database([
    { date: first.to, quantity: "2.25", rate: "100.0001" },
    { date: second.from, quantity: "0.5", rate: "300" },
    { date: second.to, quantity: "1", rate: "100" }
  ]);
  const values = await pieceworkTotals(tx, "cycle", "employee", calculationWorkRanges([first, second], period));
  expect(values).toEqual(["225.000225", "250"]);
  expect(tx.payrollPiecework.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { cycleId: "cycle", employeeId: "employee" } }));
});

it("uses the full cycle for a single salary segment", async () => {
  const tx = database([{ date: period.to, quantity: "3", rate: "2" }]);
  await expect(pieceworkTotals(tx, "cycle", "employee", calculationWorkRanges([{}], period))).resolves.toEqual(["6"]);
});

it("rejects invalid and overlapping salary segments", () => {
  expect(() => calculationWorkRanges([first, { ...second, from: "2026-12-15" }], period)).toThrow("không được trùng ngày");
  expect(() => calculationWorkRanges([first, { ...second, to: "2026-12-32" }], period)).toThrow("trong khoảng của kỳ lương");
});

it("rejects a salary calculation that omits a day with recorded piecework", async () => {
  const tx = database([{ date: "2026-12-16", quantity: "3", rate: "2" }]);
  const ranges = calculationWorkRanges([first, { ...second, from: "2026-12-17" }], period);
  await expect(pieceworkTotals(tx, "cycle", "employee", ranges)).rejects.toThrow("bao gồm mọi ngày");
});
