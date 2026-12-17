import { NotFoundException } from "@nestjs/common";
import { parseShiftLine, shiftFields } from "./shift-import";
import { ShiftsService } from "./shifts.service";

const fields = [0, 1, 2, 3, 9, 10, 4, 5, 8];
const cells = ["QA38T1612", "Ca thử", "08:00", "17:00", "1", "Không hoạt động", "12:00", "13:00", "8"];
const refs = {
  departments: [{ id:"qa", name:"Phòng QA" }], levels:[{ id:"exec", name:"Executive" }],
  titles:[], positions:[], locations:[],
};
const user = {account:{id:"owner", employeeId:"employee"}} as Parameters<ShiftsService["importBatches"]>[0];
describe("AT-38 import and history", () => {
  it("keeps omitted and explicit negative options distinct without changing the calculation", () => {
    const missing = parseShiftLine(fields,cells,refs);
    expect(missing).toMatchObject({importBlankOvernight:true,importBlankMidOvertime:true});
    const explicit = parseShiftLine([...fields,14,16],[...cells,"Không","Không chấp nhận"],refs);
    expect(explicit).toMatchObject({importBlankOvernight:false,importBlankMidOvertime:false});
    expect(missing.dto).toEqual(explicit.dto);
    expect(parseShiftLine([...fields,14,16],[...cells,"--",""],refs))
      .toMatchObject({importBlankOvernight:true,importBlankMidOvertime:true});
  });
  it.each([["", null], ["--", null], ["Không", false], ["Có", true]] as const)(
    "preserves the main shift date choice %s from column AD", (raw, expected) => {
      const result = parseShiftLine([...fields, 29], [...cells, raw], refs);
      expect(result.dto.overtimeOnShiftDate).toBe(expected);
    },
  );
  it.each([
    ["A", "06:15", "11:45", "5.5", "0.6875", "Không", "12:00-13:15", "1.25", "0.15625"],
    ["B", "21:45", "05:10", "7.42", "1", "Có", "20:15-21:20", "1.08333", "0.135"],
  ])("keeps Trial QA38%s1712 fractional hours and units", (key,start,end,hours,units,overnight,ot,oh,ou) => {
    const detail = "- "+ot+" (Hôm nay) | Qua ngày: Không | Loại: Tính công | Tổng giờ: "+oh+" | Số công: "+ou;
    const row = parseShiftLine([0,1,2,3,8,9,10,14,35],["QA38"+key+"1712","QA",start,end,hours,units,"Không hoạt động",overnight,detail],refs);
    expect(row).toMatchObject({active:false,minutes:Math.round(Number(hours)*60),dto:{
      workUnits:Number(units),overtimeSegments:[{workUnits:Number(ou)}],
    }});
  });
  it("reads the Trial fields in workbook order and keeps a separate automation scope", () => {
    expect(shiftFields).toHaveLength(37);
    const line=parseShiftLine([...fields, 11, 12, 13, 22, 27, 32, 34],
      [...cells, "Áp dụng cho giờ vào và giờ nghỉ của ca", "00:30", "0.0208333333", "Có", "Executive", "Phòng QA", "Có"], refs);
    expect(line).toMatchObject({active:false,minutes:480,dto:{
      flexMode:"with_break",flexBeforeMinutes:30,flexAfterMinutes:30,flexAfterLeave:true,
      autoCheckoutLevelIds:["exec"],automationTargets:["@department:qa"],applyDepartmentIds:[]
    }});
  });
  it("reads Trial 967 with a split shift and overnight overtime and rejects conflicting summaries", () => {
    const intervals = "- 08:00-12:00 | Qua ngày: Không | Tổng giờ: 4 | Số công: 0.5\r\n"+
      "- 14:00-18:00 | Qua ngày: Không | Tổng giờ: 4 | Số công: 0.5";
    const ot = "- 22:00-01:00 (Hôm nay) | Qua ngày: Có | Loại: Tính công | Tổng giờ: 3 | Số công: 0.375";
    const parse = (detail=intervals,hours="8",units="1",end="18:00") => parseShiftLine(
      [0,1,2,3,8,9,28,36,35],["QA38MULTI1612","QA","08:00",end,hours,units,"Có",detail,ot],refs);
    expect(parse().dto).toMatchObject({
      segments:[{startMinute:480,endMinute:720,workUnits:0.5},{startMinute:840,endMinute:1080,workUnits:0.5}],
      overtimeSegments:[{startMinute:1320,endMinute:60,workUnits:0.375,nextDay:false}]
    });
    expect(()=>parse(intervals.replace("Không","Có"))).toThrow("qua ngày");
    expect(()=>parse(intervals.replace("giờ: 4","giờ: 3"))).toThrow("tổng giờ");
    expect(()=>parse(intervals,"10")).toThrow("tổng giờ");
    expect(()=>parse(intervals,"8","2")).toThrow("tổng công");
    expect(()=>parse(intervals,"8","1","17:00")).toThrow("giờ ra");
    expect(()=>parse(intervals+"\n?")).toThrow("định dạng");
    expect(parseShiftLine([0,1,2,3,9,28],["X","QA","08:00|14:00","12:00|18:00","0.5|0.5","Có"],refs).dto.segments)
      .toEqual(parse().dto.segments);
  });
  it("accepts Trial detection titles independently from the general scope", () => {
    const line = parseShiftLine([...fields, 23, 24], [...cells, "Có", "XDKM - TPKD"],
      { ...refs, titles: [{ id: "title", name: "XDKM - TPKD" }] });
    expect(line.dto).toMatchObject({ autoDetect: true, applyJobTitleIds: ["title"], automationTargets: [] });
  });
  it("reads the 37th Excel column without splitting its attributes into separate overtime periods", () => {
    const line = "- 17:00-18:00 (Hôm nay) | Qua ngày: Không | Loại: Tính công | Tổng giờ: 1 | Số công: 0.125";
    const parsed = parseShiftLine([...fields,35],[...cells,line],refs);
    expect(parsed.dto.overtimeSegments).toMatchObject([{ startMinute:1020,endMinute:1080,mode:"work",nextDay:false,workUnits:0.125 }]);
    expect(()=>parseShiftLine([...fields,35],[...cells,line.replace("giờ: 1","giờ: 2")],refs)).toThrow("không khớp");
  });

  it("rejects ambiguous scopes and missing checkout targets", () => {
    expect(()=>parseShiftLine([...fields,32],[...cells,"Phòng QA"],{...refs,positions:[{id:"other",name:"Phòng QA"}]})).toThrow(/duy nhất/);
    expect(()=>parseShiftLine([...fields,22],[...cells,"Có"],refs)).toThrow(/cấp bậc/);
  });
  it("matches Trial job 3996, audits valid rows only and isolates history by account", async () => {
    const empty={findMany:jest.fn().mockResolvedValue([])};
    const createMany=jest.fn().mockResolvedValueOnce({count:1}).mockResolvedValueOnce({count:0});
    const auditLog={create:jest.fn(),findMany:jest.fn().mockResolvedValue([])};
    const db={department:empty,jobPosition:empty,jobLevel:empty,jobTitle:empty,attendanceLocation:empty,auditLog,
      $transaction:jest.fn().mockImplementation(fn=>fn({shift:{createMany},auditLog}))};
    const recalc={rulesChanged:jest.fn()};
    const service=new ShiftsService(db as never,{contextFields:()=>({})} as never,recalc as never);
    const columns=["A","B","C","D","E","F","G","H","I"];
    const result=await service.importShifts({fields,columns,rows:[{cells},{cells},{cells:["",...cells.slice(1)]}]},user);
    expect(result).toMatchObject({success:1,total:3});
    expect(createMany).toHaveBeenCalledTimes(2);
    expect(createMany.mock.calls[0][0]).toMatchObject({skipDuplicates:true,data:[{status:"archived",requiredMinutes:480,importBlankOvernight:true,importBlankMidOvertime:true}]});
    expect(auditLog.create).toHaveBeenCalledTimes(2);
    expect(auditLog.create.mock.calls[1][0].data).toMatchObject({actorAccountId:"owner",entityId:result.job,
      action:"shift.import",afterValue:{fields,columns,rows:[{id:expect.any(String)},{error:"Mã ca đã tồn tại."},{error:"Mã ca không được trống."}]}});
    expect(recalc.rulesChanged).not.toHaveBeenCalled();
    auditLog.findMany.mockResolvedValueOnce([auditLog.create.mock.calls[1][0].data]);
    const latest = (await service.importBatches(user)).batches[0];
    expect(latest).toMatchObject({fields, columns, success:1, total:3});
    expect(latest).not.toHaveProperty("rows");
    await expect(service.importBatches(user,"other")).rejects.toThrow(NotFoundException);
    expect(auditLog.findMany.mock.calls[1][0].where).toMatchObject({entityId:"other",actorAccountId:"owner"});
  });
});
