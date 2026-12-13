import { assertReasonLimits, overtimeReasonChoices, reasonWindows } from "./overtime-reasons";
import { overtimeCreditWindows } from "./request-overtime-credit";

it("clips breaks to approved windows, including midnight, and deducts overlaps only once", () => {
  const parts = reasonWindows({ start: 1320, end: 1560 }, [
    { fromTime: "21:30", toTime: "22:10" }, { fromTime: "23:50", toTime: "00:30" },
    { fromTime: "00:15", toTime: "00:45" }, { fromTime: "02:00", toTime: "03:00" }
  ]);
  expect(parts).toEqual([{ start: 1330, end: 1430 }, { start: 1485, end: 1560 }]);
  const request = { id: "ot", type: "overtime", payload: { date: "2026-12-01", fromTime: "22:00", toTime: "02:00",
    compensationMode: "leave", attendanceCloseRequested: true, workWindows: parts } };
  const windows = overtimeCreditWindows(request, "Asia/Ho_Chi_Minh");
  expect(windows.map(row => (row.checkOut.getTime() - row.checkIn.getTime()) / 60000)).toEqual([100, 75]);
  expect(() => reasonWindows({ start: 0, end: 240 }, [{ fromTime: "00:30", toTime: "00:30" }])).toThrow("khác nhau");
});

it("explicit account membership overrides department and position restrictions", async () => {
  const base = { id: "A", departmentIds: ["other"], positionIds: ["other"], accountIds: ["mine"] };
  const tx = { employee: { findUnique: async () => ({ departmentId: "D", positionId: "P", userAccountId: "mine" }) },
    overtimeReason: { findMany: async () => [base, { ...base, id: "B", accountIds: [] },
      { id: "C", departmentIds: [], positionIds: [], accountIds: [] }] } };
  expect((await overtimeReasonChoices(tx as never, "staff")).map(item => item.id)).toEqual(["A", "C"]);
});

it.each(["week", "month"])("counts approved and pending uses, excludes the edited request, handles %s boundaries", async period => {
  const reason = { id: "allowed", name: "Test", period, maximum: 1 };
  const row = { reasonId: reason.id, date: "2026-12-31" };
  const findMany = jest.fn().mockResolvedValue([{ payload: { ranges: [{ ...row, date: "2027-01-01" }] } }]);
  const tx = { request: { findMany } };
  const check = assertReasonLimits(tx as never, "staff", [row], [reason] as never, "self");
  if (period === "week") await expect(check).rejects.toThrow("1 lần/tuần");
  else await expect(check).resolves.toBeUndefined();
  expect(findMany.mock.calls[0][0].where).toMatchObject({ requesterId: "staff", id: { not: "self" }, status: { in: ["pending", "approved"] } });
  await expect(assertReasonLimits(tx as never, "staff", [row, row], [reason] as never)).rejects.toThrow("tối đa");
  await expect(assertReasonLimits(tx as never, "staff", [row], [])).rejects.toThrow("không còn áp dụng");
});
