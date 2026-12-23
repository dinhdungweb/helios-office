import { compensationMovements, compensationPeriod } from "./attendance-template-compensation";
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

it("preserves request compensatory windows separately, including midnight attribution, without paid OT",()=>{
 const window={type:"overtime",paid:false,workDate:new Date("2026-12-10"),checkIn:new Date("2026-12-10T22:00:00+07:00"),checkOut:new Date("2026-12-11T02:00:00+07:00")};
 const whole=toRequestInputs([window]);expect(whole.overtime.size).toBe(0);expect(whole.overtimeWindows.size).toBe(0);
 expect(whole.requestCompensatoryWindows.get("2026-12-10")).toEqual([{start:window.checkIn,end:window.checkOut}]);
 const split=toRequestInputs([window],{overnightToStartDay:false,timeZone:"Asia/Ho_Chi_Minh"});
 expect(split.requestCompensatoryWindows.get("2026-12-10")).toEqual([{start:window.checkIn,end:new Date("2026-12-11T00:00:00+07:00")}]);
 expect(split.requestCompensatoryWindows.get("2026-12-11")).toEqual([{start:new Date("2026-12-11T00:00:00+07:00"),end:window.checkOut}]);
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
  it("does not lend punches for a required row even when another row of the same request does not require them",()=>{
    const input=toRequestInputs([{...evening,before:{attendanceCloseRequested:true}},{...evening,checkIn:new Date("2025-01-01T13:00:00Z"),checkOut:new Date("2025-01-01T14:00:00Z"),before:{attendanceCloseRequested:false}}],{overtimePunchRequests:new Set(["ot-1"])});
    expect(input.explanations.get("2025-01-01")).toEqual([new Date("2025-01-01T13:00:00Z"),new Date("2025-01-01T14:00:00Z")]);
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

describe("AT-27 overtime Chốt=Có",()=>{
  const time=(value:string)=>new Date(`2026-12-${value}:00+07:00`);
  const row={type:"overtime",paid:true,workDate:new Date("2026-12-11"),checkIn:time("11T18:00"),checkOut:time("11T20:00"),sourceRequestId:"required",before:{attendanceCloseRequested:true}};
  const recordedPunches=[{time:time("11T06:00"),direction:"out" as const},{time:time("11T18:30"),direction:"in" as const},{time:time("11T19:30"),direction:"out" as const}];
  it.each([false,true])("clips required paid/NB windows to the same actual hour, paid=%s",paid=>{
    const result=toRequestInputs([{...row,paid}],{recordedPunches,timeZone:"Asia/Ho_Chi_Minh"});
    expect((paid?result.overtimeWindows:result.requestCompensatoryWindows).get("2026-12-11")).toEqual([{start:time("11T18:30"),end:time("11T19:30")}]);
    expect(result.overtime.get("2026-12-11")).toBe(paid?60:undefined);
  });
  it("keeps the final checkout's seconds only when the request needs a punch", () => {
    const last = new Date("2026-12-11T19:26:10+07:00");
    const options = { timeZone: "Asia/Ho_Chi_Minh", punchPairing: "first_last" as const,
      recordedPunches: [time("11T08:10"), time("11T18:03"), last].map(time => ({ time })) };
    const checked = toRequestInputs([row], options);
    expect(checked.overtimeWindows.get("2026-12-11")).toEqual([{ start: row.checkIn, end: last }]);
    expect(checked.overtime.get("2026-12-11")).toBe(86);
    const approved = toRequestInputs([{ ...row, before: { attendanceCloseRequested: false } }], options);
    expect(approved.overtime.get("2026-12-11")).toBe(120);
  });
  it("requires actual records even when another unrequired row lends punches",()=>{
    const result=toRequestInputs([row,{...row,before:{attendanceCloseRequested:false},checkIn:time("11T20:00"),checkOut:time("11T22:00")}],{overtimePunchRequests:new Set(["required"]),timeZone:"Asia/Ho_Chi_Minh"});
    expect(result.overtime.get("2026-12-11")).toBe(120);
    expect(result.overtimeWindows.get("2026-12-11")).toEqual([{start:time("11T20:00"),end:time("11T22:00")}]);
    expect(result.explanations.get("2026-12-11")).toEqual([time("11T20:00"),time("11T22:00")]);
  });
  it("uses the original request requirement for legacy adjustments but allows a saved row override",()=>{
    const required=toRequestInputs([{...row,before:undefined}],{overtimeRequiredRequests:new Set(["required"])});
    expect(required.overtime.size).toBe(0);
    const overridden=toRequestInputs([{...row,before:{attendanceCloseRequested:false}}],{overtimeRequiredRequests:new Set(["required"])});
    expect(overridden.overtime.get("2026-12-11")).toBe(120);
  });
  it("accepts approved check-in/out corrections independently of synthetic overtime",()=>{
    const correction={type:"explanation",paid:null,workDate:row.workDate,checkIn:time("11T18:30"),checkOut:time("11T19:30")};
    expect(toRequestInputs([row,correction],{timeZone:"Asia/Ho_Chi_Minh"}).overtime.get("2026-12-11")).toBe(60);
  });
  it("pairs before splitting at midnight",()=>{
    const overnight={...row,paid:false,workDate:new Date("2026-12-10"),checkIn:time("10T22:00"),checkOut:time("11T02:00")};
    const result=toRequestInputs([overnight],{timeZone:"Asia/Ho_Chi_Minh",overnightToStartDay:false,recordedPunches:[{time:time("10T23:30"),direction:"in"},{time:time("11T01:30"),direction:"out"}]});
    expect(result.requestCompensatoryWindows.get("2026-12-10")).toEqual([{start:time("10T23:30"),end:time("11T00:00")}]);
    expect(result.requestCompensatoryWindows.get("2026-12-11")).toEqual([{start:time("11T00:00"),end:time("11T01:30")}]);
  });
});

it.each([["pairs", 120], ["first_last", 150]] as const)(
  "LV-39 keeps one credit on the request date and splits overnight attendance only, %s",
  (punchPairing, minutes) => {
    const date = "2026-11-30", start = +new Date(date + "T23:00:00+07:00");
    const at = (minute: number) => new Date(start + minute * 60000);
    const adjustment = { type: "overtime", paid: false, sourceRequestId: "ot",
      workDate: new Date(date), checkIn: at(0), checkOut: at(150), before: { attendanceCloseRequested: true } };
    const input = toRequestInputs([adjustment], {
      timeZone: "Asia/Ho_Chi_Minh", overnightToStartDay: false, punchPairing,
      recordedPunches: [-10, 45, 75, 75, 165].map(offset => ({ time: at(offset) })),
    });
    expect([...input.requestCompensatoryCredits]).toEqual([[date, [{requestId:"ot", minutes}]]]);
    expect([...input.requestCompensatoryWindows.keys()]).toEqual([date, "2026-12-01"]);
    const recorded = input.requestCompensatoryCredits.get(date)![0].minutes;
    const movements = compensationMovements(2026, [{
      field:"adjusted", requestId:"ot", effectiveDate:null, createdAt:at(180),
      amount:Math.floor(recorded * 100 / 480) / 100,
    }], new Map([["ot", {type:"overtime", status:"approved", payload:{},
      overtimeCreditSource:{ minutesByDate:{[date]:recorded} }}]]), 480, "Asia/Ho_Chi_Minh");
    expect(compensationPeriod(movements, "2026-12-01", "2026-12-31", "2026-12-21"))
      .toMatchObject({COMPENSATORY_BEGIN:minutes / 60, COMPENSATORY_ADD:0, COMPENSATORY_REST:minutes / 60});
    expect(input.overtime.size).toBe(0);
  },
);

it.each([
  ["first_last", 75], ["pairs", 45],
] as const)("LV-39 Trial 549 credits three unlabelled punches once in %s mode", (punchPairing, minutes) => {
  const date = "2026-11-30";
  const at = (offset: number) => new Date(+new Date(date + "T23:00:00+07:00") + offset * 60000);
  const result = toRequestInputs([{
    type: "overtime", paid: false, sourceRequestId: "ot", workDate: new Date(date),
    checkIn: at(0), checkOut: at(150), before: { attendanceCloseRequested: true },
  }], {
    timeZone: "Asia/Ho_Chi_Minh", overnightToStartDay: false, punchPairing,
    recordedPunches: [75, -10, 45, 75].map(offset => ({time: at(offset)})),
  });
  expect([...result.requestCompensatoryCredits]).toEqual([[date, [{requestId: "ot", minutes}]]]);
  expect(result.requestCompensatoryWindows.get("2026-12-01")).toEqual(
    punchPairing === "first_last" ? [{start: at(60), end: at(75)}] : undefined,
  );
  expect(result.overtime.size).toBe(0);
});

it("AT-38 distinguishes approved exits from arrivals and overtime punches", () => {
  const workDate = new Date("2026-12-21");
  const time = (value: string) => new Date("2026-12-21T" + value + ":00+07:00");
  const data = toRequestInputs([
    { type: "explanation", workDate, paid: null, checkIn: time("08:00"), checkOut: null },
    { type: "explanation", workDate, paid: null, checkIn: null, checkOut: time("11:45") },
    { type: "overtime", workDate, paid: null, checkIn: time("18:00"), checkOut: time("19:00"), sourceRequestId: "ot" },
  ], { overtimePunchRequests: new Set(["ot"]) });
  expect(data.explanationCheckouts).toEqual(new Set([+time("11:45")]));
  expect(data.explanations.get("2026-12-21")).toHaveLength(4);
});
