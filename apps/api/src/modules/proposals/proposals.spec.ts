import type { Request } from "@prisma/client";
import { RequestTypeRegistry } from "../approvals/engine/request-types";
import { entriesOf } from "../leave-calendar/leave-calendar.service";
import { ProposalRequestHandler } from "./proposal-request.handler";

// Phase 3b task 12: proposals (LV-23) and the department leave calendar cells (LV-25).
describe("ProposalRequestHandler (LV-23)", () => {
  const handler = new ProposalRequestHandler(new RequestTypeRegistry());

  it("totals the items in whole VND and exposes the amount to workflow conditions", async () => {
    const { payload, summary } = await handler.prepare({
      kind: "purchase",
      title: "Mua laptop",
      items: [
        { name: "Laptop", quantity: 2, unitPrice: 18_500_000 },
        { name: "Chuột", quantity: 3, unitPrice: 199_999 }
      ],
      neededBy: "2026-12-15"
    });
    expect(payload.items.map((item) => item.amount)).toEqual([37_000_000, 599_997]);
    expect(payload.totalAmount).toBe(37_599_997);
    expect(summary).toMatchObject({ title: "Đề xuất mua sắm: Mua laptop", subType: "purchase", quantity: null, fromDate: new Date("2026-12-15T00:00:00.000Z") });
    expect(handler.conditionRecord({ payload } as unknown as Request)).toEqual({ amount: 37_599_997, proposal_kind: "purchase", item_count: 2 });
  });

  it("needs a payee for a payment and at least one item", async () => {
    await expect(handler.prepare({ kind: "payment", title: "Trả tiền in", items: [{ name: "In ấn", quantity: 1, unitPrice: 500_000 }] })).rejects.toThrow("người / đơn vị nhận tiền");
    await expect(handler.prepare({ kind: "advance", title: "Tạm ứng", items: [] })).rejects.toThrow("ít nhất một hạng mục");
  });
});

describe("leave calendar cells (LV-25)", () => {
  it("turns leave, trips and time out into dated cells without reasons", () => {
    expect(entriesOf({ id: "r1", code: "NP-1", type: "leave", status: "approved", payload: { leaveTypeName: "Nghỉ phép năm", reason: "riêng tư", days: [{ date: "2026-12-01", minutes: 240, units: 0.5 }] } })).toEqual([
      { requestId: "r1", code: "NP-1", status: "approved", date: "2026-12-01", type: "leave", label: "Nghỉ phép năm", amount: 0.5, unit: "day" }
    ]);
    expect(entriesOf({ id: "r2", code: "CT-1", type: "business_trip", status: "pending", payload: { destination: "Huế", days: [{ date: "2026-12-02", fromTime: null, toTime: null }, { date: "2026-12-03", fromTime: null, toTime: "12:00" }] } }).map((cell) => `${cell.date}:${cell.amount}`)).toEqual(["2026-12-02:1", "2026-12-03:0.5"]);
    expect(entriesOf({ id: "r3", code: "VM-1", type: "absence", status: "approved", payload: { kind: "personal", ranges: [{ date: "2026-12-04", fromTime: "14:00", toTime: "15:30", minutes: 90 }] } })[0]).toMatchObject({ label: "Vắng mặt 14:00–15:30", amount: 1.5, unit: "hour" });
    expect(entriesOf({ id: "r4", code: "DX-1", type: "proposal", status: "approved", payload: {} })).toEqual([]);
  });
});
