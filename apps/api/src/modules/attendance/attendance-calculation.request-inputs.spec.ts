import { toRequestInputs } from "./attendance-calculation.service";

it("counts paid and legacy overtime but excludes hours already converted to compensatory leave", () => {
  const shift = { type: "overtime", workDate: new Date("2026-12-01"), checkIn: new Date("2026-12-01T11:00:00Z"), checkOut: new Date("2026-12-01T13:00:00Z") };
  const input = toRequestInputs([{ ...shift, paid: null }, { ...shift, paid: true }, { ...shift, paid: false }]);
  expect(input.overtime.get("2026-12-01")).toBe(240);
});

describe("AT-52 Cho phép giờ làm thêm qua ngày tính vào ngày hôm trước", () => {
  // 22:00 01/01 – 07:00 02/01 Vietnam time (UTC+7).
  const overnight = { type: "overtime", paid: true, workDate: new Date("2025-01-01"), checkIn: new Date("2025-01-01T15:00:00Z"), checkOut: new Date("2025-01-02T00:00:00Z") };
  it("counts all 9 hours on the start date when on (the default)", () => {
    const input = toRequestInputs([overnight], { overnightToStartDay: true, timeZone: "Asia/Ho_Chi_Minh" });
    expect(input.overtime.get("2025-01-01")).toBe(540);
    expect(input.overtime.get("2025-01-02")).toBeUndefined();
    expect(toRequestInputs([overnight]).overtime.get("2025-01-01")).toBe(540);
  });
  it("splits at midnight when off: 2 hours on 01/01, 7 hours on 02/01", () => {
    const input = toRequestInputs([overnight], { overnightToStartDay: false, timeZone: "Asia/Ho_Chi_Minh" });
    expect(input.overtime.get("2025-01-01")).toBe(120);
    expect(input.overtime.get("2025-01-02")).toBe(420);
  });
});
