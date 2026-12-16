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
  it("reads the Trial fields in workbook order and keeps a separate automation scope", () => {
    expect(shiftFields).toHaveLength(36);
    const line=parseShiftLine([...fields, 11, 12, 13, 22, 27, 32, 34],
      [...cells, "Áp dụng cho giờ vào và giờ nghỉ của ca", "00:30", "0.0208333333", "Có", "Executive", "Phòng QA", "Có"], refs);
    expect(line).toMatchObject({active:false,minutes:480,dto:{
      flexMode:"with_break",flexBeforeMinutes:30,flexAfterMinutes:30,flexAfterLeave:true,
      autoCheckoutLevelIds:["exec"],automationTargets:["@department:qa"],applyDepartmentIds:[]
    }});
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
    expect(createMany.mock.calls[0][0]).toMatchObject({skipDuplicates:true,data:[{status:"archived",requiredMinutes:480}]});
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
