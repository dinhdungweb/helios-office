import { recordedOvertimeSpans, type RecordedPunch } from "./request-overtime";

const at = (value: string) => new Date(`2026-12-${value}:00+07:00`);
const punch = (value: string, direction?: "in" | "out"): RecordedPunch => ({time:at(value),direction});
const window = {start:at("11T18:00").getTime(),end:at("11T20:00").getTime()};
const minutes = (records: RecordedPunch[], pairing: "first_last" | "pairs" = "first_last") => recordedOvertimeSpans(window,records,pairing).reduce((sum,span)=>sum+(span.end-span.start)/60000,0);

describe("AT-27 actual overtime punches",()=>{
  it("matches Trial: an earlier night checkout and 18:30–19:30 credit one hour of the 18–20 request",()=>{
    expect(minutes([punch("10T22:00","in"),punch("11T06:00","out"),punch("11T18:30","in"),punch("11T19:30","out")])).toBe(60);
  });
  it("does not create a completed pair from no punches or a single direction",()=>{
    expect(minutes([])).toBe(0);
    expect(minutes([punch("11T18:30","in")])).toBe(0);
    expect(minutes([punch("11T19:30","out")])).toBe(0);
    expect(minutes([punch("11T18:30","in"),punch("11T20:30","in"),punch("11T21:30","out")])).toBe(0);
  });
  it("clips at both approved boundaries",()=>{
    expect(minutes([punch("11T17:30","in"),punch("11T19:30","out")])).toBe(90);
    expect(minutes([punch("11T18:30","in"),punch("11T21:00","out")])).toBe(90);
    expect(minutes([punch("11T17:30","in"),punch("11T21:00","out")])).toBe(120);
  });
  it("respects pairs versus first/last and ignores duplicate synchronization",()=>{
    const records=[punch("11T18:00","in"),punch("11T18:30","out"),punch("11T19:00","in"),punch("11T20:00","out"),punch("11T20:00","out")];
    expect(minutes(records,"pairs")).toBe(90);
    expect(minutes(records,"first_last")).toBe(120);
  });
  it("supports machines with unlabelled punches according to the configured pairing",()=>{
    const records=[punch("11T18:00"),punch("11T18:30"),punch("11T19:00"),punch("11T20:00")];
    expect(minutes(records,"pairs")).toBe(90);
    expect(minutes(records,"first_last")).toBe(120);
  });
  it("does not bridge two separate shifts across an overnight request",()=>{
    const overnight={start:at("10T23:00").getTime(),end:at("11T02:00").getTime()};
    const records=[punch("10T08:00","in"),punch("10T17:00","out"),punch("11T08:00","in"),punch("11T17:00","out")];
    expect(recordedOvertimeSpans(overnight,records)).toEqual([]);
    expect(recordedOvertimeSpans(overnight,[punch("10T23:30","in"),punch("11T01:30","out")])).toEqual([{start:at("10T23:30").getTime(),end:at("11T01:30").getTime()}]);
  });
});

it.each(["first_last", "pairs"] as const)("does not bridge unlabelled day shifts in %s mode", pairing => {
  const overnight = { start: at("10T23:00").getTime(), end: at("11T02:00").getTime() };
  const before = [punch("10T08:00"), punch("10T17:00")];
  const after = [punch("11T08:00"), punch("11T17:00")];
  expect(recordedOvertimeSpans(overnight, [...before, ...after], pairing)).toEqual([]);
  expect(recordedOvertimeSpans(overnight, [...before, punch("10T23:30"), punch("11T01:30"), ...after], pairing))
    .toEqual([{ start: at("10T23:30").getTime(), end: at("11T01:30").getTime() }]);
});

it("retains a labelled checkout when a duplicate from an unlabelled reader arrives", () => {
  expect(minutes([punch("11T17:00", "out"), punch("11T17:00"), punch("11T19:00", "out")])).toBe(0);
});

it.each(["pairs","first_last"] as const)("LV-39 clips unlabelled punches across a month boundary in %s mode", mode => {
  const start = +new Date("2026-11-30T23:00:00+07:00");
  const instant = (minutes: number) => new Date(start + minutes * 60000);
  const request = { start, end: +instant(150) };
  const punches = [-10, 45, 75, 75, 165].map(offset => ({time: instant(offset)}));
  expect(recordedOvertimeSpans(request, punches, mode)).toEqual(mode === "pairs"
    ? [{start, end: +instant(45)}, {start: +instant(75), end: request.end}] : [request]);
  expect(recordedOvertimeSpans(request, [punches[0]], mode)).toEqual([]);
});

it("uses an odd final same-day punch only for first/last on an unlabelled reader", () => {
  const zone = "Asia/Ho_Chi_Minh";
  const records = [punch("11T08:15"), punch("11T18:01"), punch("11T19:58")];
  const start = window.start;
  expect(recordedOvertimeSpans(window, records, "first_last", zone)).toEqual([{start, end: +records[2].time}]);
  expect(recordedOvertimeSpans(window, records, "pairs", zone)).toEqual([{start, end: +records[1].time}]);
  expect(recordedOvertimeSpans(window, [...records.slice(0, 2), punch("11T19:58", "in")], "first_last", zone))
    .toEqual([{start, end: +records[1].time}]);
  const night = { start: +at("10T23:00"), end: +at("11T02:00") };
  expect(recordedOvertimeSpans(night, [punch("10T08:00"), punch("10T17:00"), ...records], "first_last", zone)).toEqual([]);
});
