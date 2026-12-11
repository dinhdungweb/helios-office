import { dropTripsUnderLeave, toRequestInputs } from "./attendance-calculation.service";
it("passes only a request's own punch requirement to absence and trip windows",()=>{
 const date=new Date("2026-12-02"),start=new Date("2026-12-02T01:00:00Z"),end=new Date("2026-12-02T10:00:00Z");
 const adjustments=[{type:"business_trip",workDate:date,checkIn:null,checkOut:null,paid:true,sourceRequestId:"required"},{type:"absence",workDate:date,checkIn:start,checkOut:end,paid:true,sourceRequestId:"required"}];
 const required=toRequestInputs(adjustments,{punchRequiredRequests:new Set(["required"])});
 expect(required.businessTrips.get("2026-12-02")?.[0].requiresPunches).toBe(true);
 expect(required.absences.get("2026-12-02")?.[0]).toMatchObject({counted:true,requiresPunches:true});
 const other=toRequestInputs(adjustments,{punchRequiredRequests:new Set(["another"])});
 expect(other.businessTrips.get("2026-12-02")?.[0]).not.toHaveProperty("requiresPunches");
 expect(other.absences.get("2026-12-02")?.[0]).not.toHaveProperty("requiresPunches");
});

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

describe("AT-53 Lấy thời gian đơn làm thêm (không yêu cầu chốt) để tính giờ chấm công cho ca chính", () => {
  // 17:00 – 20:00 Vietnam time after an 08:00 – 17:00 shift.
  const evening = { type: "overtime", paid: true, workDate: new Date("2025-01-01"), checkIn: new Date("2025-01-01T10:00:00Z"), checkOut: new Date("2025-01-01T13:00:00Z"), sourceRequestId: "ot-1" };
  it("counts the overtime start / end as punches of the work date for a listed request", () => {
    const input = toRequestInputs([evening], { overtimePunchRequests: new Set(["ot-1"]) });
    expect(input.explanations.get("2025-01-01")).toEqual([evening.checkIn, evening.checkOut]);
    expect(input.overtime.get("2025-01-01")).toBe(180);
  });
  it("adds no punches when off or when the request asks for attendance close", () => {
    expect(toRequestInputs([evening]).explanations.size).toBe(0);
    expect(toRequestInputs([evening], { overtimePunchRequests: new Set(["ot-2"]) }).explanations.size).toBe(0);
  });
  it("still lends punches when the overtime is taken as compensatory leave", () => {
    const input = toRequestInputs([{ ...evening, paid: false }], { overtimePunchRequests: new Set(["ot-1"]) });
    expect(input.explanations.get("2025-01-01")).toHaveLength(2);
    expect(input.overtime.size).toBe(0);
  });
});

describe("AT-55 Ưu tiên tính theo đơn xin nghỉ khi trùng ngày với đơn công tác", () => {
  const trips = () => new Map([["2025-01-01", [{ start: null, end: null }]], ["2025-01-02", [{ start: null, end: null }]]]);
  it("drops the trip of a date with leave not taken by the hour", () => {
    const map = trips();
    dropTripsUnderLeave(map, [{ type: "leave", workDate: new Date("2025-01-01"), sourceRequestId: "day-leave" }], new Set(["hour-leave"]));
    expect([...map.keys()]).toEqual(["2025-01-02"]);
  });
  it("keeps the trip under hourly leave or other adjustments", () => {
    const map = trips();
    dropTripsUnderLeave(map, [
      { type: "leave", workDate: new Date("2025-01-01"), sourceRequestId: "hour-leave" },
      { type: "absence", workDate: new Date("2025-01-02"), sourceRequestId: "x" }
    ], new Set(["hour-leave"]));
    expect(map.size).toBe(2);
  });
});
