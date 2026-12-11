import {templateMissionBookedHours, templateMissionCredits} from "./attendance-template-mission-hours";
const tz = "Asia/Ho_Chi_Minh", date = "2026-12-08";
const instant = (clock: string) => Date.parse(`${date}T${clock}:00+07:00`);
const windows = new Map([["e:" + date, [{start: instant("08:00"), end: instant("12:00")}, {start: instant("13:00"), end: instant("17:00")}]]]);
describe("mission source provenance", () => {
  it("counts booked working hours, omitting lunch and preserving full-day and partial endpoints", () => {
    expect(templateMissionBookedHours(windows,"e",date,null,null,tz)).toBe(8);
    expect(templateMissionBookedHours(windows,"e",date,"11:30","13:30",tz)).toBe(1);
    expect(templateMissionBookedHours(windows,"e",date,"13:00",null,tz)).toBe(4);
    expect(templateMissionBookedHours(undefined,"e",date,null,null,tz)).toBeNull();
    expect(templateMissionBookedHours(windows,"e",date,"12:90",null,tz)).toBeNull();
  });
  it("keeps midnight on the following date", () => {
    const overnight = new Map([["e:" + date,[{start:instant("22:00"),end:instant("22:00")+8*3600000}]]]);
    expect(templateMissionBookedHours(overnight,"e",date,"23:00","05:00",tz)).toBe(6);
  });
  it("uses attributed credits across shifts and distinguishes actual zero from missing historical data", () => {
    const row = (policySnapshot: unknown) => ({employeeId:"e",workDate:new Date(date),shiftId:"s",policySnapshot});
    const credits = (minutes: number) => [{requestId:"r",minutes,nightMinutes:0,bookedMinutes:240,units:0.5}];
    expect(templateMissionCredits([row({templateSourceVersion:1,shiftParts:[{missionCredits:credits(120)},{missionCredits:credits(240)}]})]).get("e:"+date)?.get("r")).toBe(6);
    expect(templateMissionCredits([row({templateSourceVersion:1,shiftParts:[{missionCredits:[]}]})]).get("e:"+date)?.size).toBe(0);
    expect(templateMissionCredits([row({shiftParts:[{}]})]).get("e:"+date)).toBeNull();
    expect(templateMissionCredits([row({templateSourceVersion:1,shiftParts:[{missionCredits:null}]})]).get("e:"+date)).toBeNull();
  });
});
