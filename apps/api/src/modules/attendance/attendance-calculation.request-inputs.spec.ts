import { toRequestInputs } from "./attendance-calculation.service";

it("counts paid and legacy overtime but excludes hours already converted to compensatory leave", () => {
  const shift = { type: "overtime", workDate: new Date("2026-12-01"), checkIn: new Date("2026-12-01T11:00:00Z"), checkOut: new Date("2026-12-01T13:00:00Z") };
  const input = toRequestInputs([{ ...shift, paid: null }, { ...shift, paid: true }, { ...shift, paid: false }]);
  expect(input.overtime.get("2026-12-01")).toBe(240);
});
