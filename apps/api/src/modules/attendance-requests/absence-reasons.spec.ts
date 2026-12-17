import {absencePeriod,appliesToAbsence,validateAbsenceReasons} from "./absence-reasons";
import {loadTemplateExtraSources} from "../attendance/attendance-template-extra-sources";
import {compileTemplateFormulas,evaluateTemplateFormulas} from "../attendance/attendance-template-formulas";
const person={departmentId:"d",positionId:"p",userAccountId:"a"};
const rule={departmentIds:[],positionIds:[],accountIds:[]};
it("restricts account-only scopes, intersects position and department, honors explicit accounts",()=>{
  expect(appliesToAbsence(person,rule)).toBe(true);
  expect(appliesToAbsence(person,{...rule,accountIds:["other"]})).toBe(false);
  expect(appliesToAbsence(person,{...rule,positionIds:["other"],departmentIds:["d"]})).toBe(false);
  expect(appliesToAbsence(person,{...rule,positionIds:["other"],accountIds:["a"]})).toBe(true);
});
it("uses exclusive week, month and year boundaries",()=>{
  expect(absencePeriod("2027-01-01","week")).toEqual(["2026-12-28","2027-01-04"]);
  expect(absencePeriod("2026-12-29","month")).toEqual(["2026-12-01","2027-01-01"]);
  expect(absencePeriod("2026-12-29","quarter")).toEqual(["2026-10-01","2027-01-01"]);
  expect(absencePeriod("2026-05-01","quarter")).toEqual(["2026-04-01","2026-07-01"]);
  expect(absencePeriod("2026-12-29","year")).toEqual(["2026-01-01","2027-01-01"]);
});
it("rechecks applicability, version and maximum at submission and excludes the edited request",async()=>{
  const row={date:"2026-12-01",reasonId:"r",reasonVersion:1},other={payload:{ranges:[row,row]}};
  const tx={$executeRaw:jest.fn(),employee:{findUnique:jest.fn().mockResolvedValue(person)},
    absenceReason:{findMany:jest.fn().mockResolvedValue([{...rule,id:"r",version:1,maximum:2,period:"month"}])},
    request:{findMany:jest.fn().mockResolvedValue([])}};
  await validateAbsenceReasons(tx as never,"e",[row,row],"edited");
  expect(tx.request.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({id:{not:"edited"},status:{in:["pending","approved"]}})}));
  tx.request.findMany.mockResolvedValue([other]);
  await expect(validateAbsenceReasons(tx as never,"e",[row])).rejects.toThrow("Vượt quá số lần vắng mặt");
  await expect(validateAbsenceReasons(tx as never,"e",[{...row,reasonVersion:2}])).rejects.toThrow("thay đổi");
  await expect(validateAbsenceReasons(tx as never,"e",[{...row,reasonId:"unknown"}])).rejects.toThrow("không còn áp dụng");
});
it("reproduces Trial 553 with custom reasons and separately counted salary and penalty",async()=>{
  const date="2026-12-01";
  const ranges=["Ra ngoài không lương","Lý do cá nhân","Nghỉ về sớm","Khác"].map((reasonName,i)=>({date,minutes:30,kind:i===3?"company":"personal",reasonId:"r"+i,reasonName}));
  const request={findMany:jest.fn().mockResolvedValue([{requesterId:"e",type:"absence",payload:{kind:"personal",ranges,reason:"PRIVATE"}}])};
  const data=await loadTemplateExtraSources({request} as never,["e"],date,date,date,"Asia/Ho_Chi_Minh",new Set(["MEETINGS"]));
  const records=data.get("e")?.get(date)?.MEETINGS;
  expect(records?.map(r=>r.HAS_SALARY)).toEqual([0,0,0,1]);
  expect(JSON.stringify(records)).not.toContain("PRIVATE");
  const expression='COUNT(MEETINGS!HAS_PENALTY)*10000+SUM(MEETINGS!HAS_PENALTY)*1000+COUNTIF(MEETINGS!REASON,"Ra ngoài không lương")*100+COUNTIF(MEETINGS!REASON,"Lý do cá nhân")*10+COUNTIF(MEETINGS!REASON,"Nghỉ về sớm")';
  const rows=compileTemplateFormulas([{scope:"MONTH",kind:"column",key:"QA_REASONS",label:"QA",expression,result:"number",personal:false,company:true,description:""}]);
  expect(evaluateTemplateFormulas(rows,[{date,source:null}],[date],undefined,{},data.get("e")).month.QA_REASONS).toBe(40111);
});

it("counts ranges by reason and calendar period like Trial 339, including ranges in earlier requests",async()=>{
  const row={date:"2026-12-13",reasonId:"monthly"};
  const weekly={...row,reasonId:"weekly"};
  const nextMonth={...row,date:"2027-01-01"};
  const nextWeek={...weekly,date:"2026-12-14"};
  const tx={$executeRaw:jest.fn(),employee:{findUnique:jest.fn().mockResolvedValue(person)},
    absenceReason:{findMany:jest.fn().mockResolvedValue([
      {...rule,id:"monthly",maximum:2,period:"month"},
      {...rule,id:"weekly",maximum:1,period:"week"}
    ])},request:{findMany:jest.fn().mockResolvedValue([])}};
  const check=(...rows:typeof row[])=>validateAbsenceReasons(tx as never,"e",rows);
  await expect(check(row,row,row)).rejects.toThrow("2 lần/tháng");
  await expect(check(row,row,weekly)).resolves.toHaveLength(2);
  await expect(check(weekly,weekly)).rejects.toThrow("1 lần/tuần");
  await expect(check(row,row,nextMonth,weekly,nextWeek)).resolves.toHaveLength(2);
  tx.request.findMany.mockResolvedValue([{payload:{ranges:[row,weekly,nextMonth]}}]);
  await expect(check(row)).resolves.toHaveLength(2);
  await expect(check(row,row)).rejects.toThrow("2 lần/tháng");
  await expect(check(nextWeek)).resolves.toHaveLength(2);
  await expect(check(weekly)).rejects.toThrow("1 lần/tuần");
});
