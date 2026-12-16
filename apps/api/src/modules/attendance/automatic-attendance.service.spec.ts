import { AutomaticAttendanceService, overlappingDates, parseAutomaticDate } from "./automatic-attendance.service";
import type { AuthenticatedUser } from "../auth/auth.types";

const user = { account: { id: "account", employeeId: null } } as AuthenticatedUser;
const date = (s: string) => new Date(`${s}T00:00:00Z`);
const employee = { id: "e1", startDate: date("2026-12-01"), endDate: null };
function setup() {
  const rule = { id: "r1", employeeId: "e1", startDate: date("2026-12-01"), endDate: date("2026-12-03"), updatedAt: new Date(), employee };
  const prisma = {
    employee: { findFirst: jest.fn().mockResolvedValue(employee), findMany: jest.fn().mockResolvedValue([]) },
    automaticAttendanceRule: { findFirst: jest.fn().mockResolvedValue(rule), findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0), create: jest.fn().mockResolvedValue(rule), update: jest.fn().mockResolvedValue(rule), delete: jest.fn().mockResolvedValue(rule) },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
    $transaction: jest.fn()
  };
  prisma.$transaction.mockImplementation(async fn => fn(prisma));
  const scopes = { resolve: jest.fn().mockResolvedValue({ level: "department" }), employeeWhere: jest.fn().mockReturnValue({ departmentId: "d1" }) };
  const audit = { contextFields: jest.fn().mockReturnValue({ actorAccountId: "account" }) };
  const periods = { assertRangeOpen: jest.fn().mockResolvedValue(undefined) };
  const recalc = { request: jest.fn().mockResolvedValue(null) };
  const calculation = { timezone: jest.fn().mockResolvedValue("Asia/Ho_Chi_Minh") };
  const service = new AutomaticAttendanceService(prisma as never, scopes as never, audit as never, periods as never, recalc as never, calculation as never);
  return { service, prisma, periods, recalc, scopes, rule };
}
describe("automatic attendance rules", () => {
  it("keeps the same creation order within a department on initial load and when returning from date sort",async()=>{
    const {service,prisma}=setup();
    const orderBy=[{employee:{department:{name:"asc"}}},{createdAt:"asc"},{id:"asc"}];
    await service.list(user,{});
    await service.list(user,{sort:"startDate",order:"desc"});
    await service.list(user,{sort:"department",order:"asc"});
    expect(prisma.automaticAttendanceRule.findMany.mock.calls.map(([args])=>args.orderBy)).toEqual([
      orderBy,[{startDate:"desc"},{id:"asc"}],orderBy
    ]);
  });

  it("intersects a direct rule link with employee scope, even when matching any filter", async () => {
    const {service,prisma}=setup();
    const ruleId="83173b93-4dab-4a47-b42b-6b8854db0ed4";
    await service.list(user,{ruleId,match:"or",q:"QA"});
    const where={AND:[{employee:{departmentId:"d1"}},{id:ruleId},expect.objectContaining({OR:expect.any(Array)})]};
    expect(prisma.automaticAttendanceRule.findMany).toHaveBeenCalledWith(expect.objectContaining({where}));
    expect(prisma.automaticAttendanceRule.count).toHaveBeenCalledWith({where});
  });
  it("imports only recognized non-overlapping codes and records the batch with the rules", async () => {
    const { service, prisma, recalc } = setup();
    prisma.employee.findMany.mockResolvedValue([{ ...employee, code:"QA" }]);
    const good = { code:"QA", startDate:"2026-12-10", endDate:"2026-12-10" };
    const { job } = await service.importRows(user,[good,{code:"unrecognized"},good,{...good,endDate:"2026-12-09"}]);
    expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {AND:[{departmentId:"d1"},expect.anything()]} }));
    expect(prisma.automaticAttendanceRule.create).toHaveBeenCalledTimes(1);
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(2);
    const batch = prisma.auditLog.create.mock.calls[1][0].data;
    expect(batch).toMatchObject({ entityId:job, actorAccountId:"account", action:"automatic_attendance.import" });
    expect(batch.afterValue.rows.map((r:{error?:string})=>!!r.error)).toEqual([false,true,true,true]);
    expect(recalc.request.mock.calls.length).toBeLessThanOrEqual(1);
  });
  it("AT-38 identifies the matching employee only on in-scope successful rows", async () => {
    const {service,prisma}=setup();
    prisma.employee.findMany.mockResolvedValue([{...employee,fullName:"QA Test"}]);
    Object.assign(prisma.auditLog,{findMany:jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{
      entityId:"qa",createdAt:new Date(),afterValue:{started:"2026-12-16",rows:[
        {employeeId:"e1",code:"QA"},{employeeId:"removed",code:"old"},{code:"missing",error:"Không nhận diện được"}]}
    }])});
    const [entry]=await service.importHistory(user,"qa");
    expect(entry.rows).toMatchObject([{code:"QA",recognizedName:"QA Test"},{code:"—",error:"Ngoài phạm vi"},{code:"missing",error:"Không nhận diện được"}]);
    expect(JSON.stringify(entry)).not.toContain("removed");
  });
  it("restricts history to the creator and masks people now outside scope", async () => {
    const { service, prisma } = setup();
    const findMany = jest.fn().mockResolvedValueOnce([]).mockResolvedValue([{entityId:"test",createdAt:new Date(),afterValue:{started:"2026-12-16",rows:[{employeeId:"removed",code:"hidden"}]}}]);
    Object.assign(prisma.auditLog,{ findMany });
    const [entry]=await service.importHistory(user,"test");
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where:expect.objectContaining({actorAccountId:"account",entityId:"test"}) }));
    expect(entry.rows).toEqual([{code:"—",error:"Ngoài phạm vi"}]);
    findMany.mockResolvedValue([]);
    await expect(service.importHistory(user,"another")).rejects.toThrow("Không tìm thấy");
  });
  it("removes only owned batches from history, preserving schedules and audit events",async()=>{
    const {service,prisma} = setup();
    const count = jest.fn().mockResolvedValueOnce(1).mockResolvedValue(0), createMany=jest.fn();
    Object.assign(prisma.auditLog,{count,createMany});
    await service.removeImports(user,["mine"]);
    expect(createMany).toHaveBeenCalledWith({data:[expect.objectContaining({actorAccountId:"account",entityId:"mine",action:"automatic_attendance.import_removed"})]});
    await expect(service.removeImports(user,["foreign"])).rejects.toThrow("Không tìm thấy");
    expect(createMany).toHaveBeenCalledTimes(1);
    expect(prisma.automaticAttendanceRule.delete).not.toHaveBeenCalled();
  });
  it("blocks imports into locked periods before persisting the batch", async () => {
    const { service, prisma, periods } = setup();
    prisma.employee.findMany.mockResolvedValue([{ ...employee, code:"QA" }]);
    periods.assertRangeOpen.mockRejectedValue(new Error("locked"));
    await expect(service.importRows(user,[{code:"QA"}])).rejects.toThrow("locked");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it("accepts open boundaries and rejects invalid dates/overlap", () => {
    expect(parseAutomaticDate(null)).toBeNull();
    expect(() => parseAutomaticDate("2026-02-31")).toThrow();
    expect(overlappingDates({ startDate: null, endDate: date("2026-11-30") }, { startDate: date("2026-12-01"), endDate: null })).toBe(false);
    expect(overlappingDates({ startDate: null, endDate: null }, { startDate: date("2026-12-01"), endDate: null })).toBe(true);
  });
  it("creates scoped effective rule, audits and queues recalculation", async () => {
    const { service, prisma, periods, recalc, scopes } = setup();
    await service.create(user, [{ employeeId: "e1", startDate: "2026-12-01", endDate: "2026-12-03" }]);
    expect(scopes.resolve).toHaveBeenCalledWith(user, ["permission.attendance-timesheets.manage"]);
    expect(prisma.employee.findFirst).toHaveBeenCalledWith(expect.objectContaining({where:{AND:[{id:"e1"},{departmentId:"d1"}]}}));
    expect(periods.assertRangeOpen).toHaveBeenCalledWith("2026-12-01", "2026-12-03");
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({action:"automatic_attendance.create",actorAccountId:"account"})}));
    expect(recalc.request).toHaveBeenCalledWith(expect.objectContaining({employeeIds:["e1"],from:"2026-12-01",to:"2026-12-03"}));
  });
  it("refuses locked and out-of-scope employees before any write", async () => {
    const { service, prisma, periods } = setup();
    periods.assertRangeOpen.mockRejectedValueOnce(new Error("locked"));
    await expect(service.create(user,[{employeeId:"e1",startDate:"2026-12-01",endDate:"2026-12-03"}])).rejects.toThrow("locked");
    expect(prisma.automaticAttendanceRule.create).not.toHaveBeenCalled();
    prisma.employee.findFirst.mockResolvedValueOnce(null);
    await expect(service.create(user,[{employeeId:"e2"}])).rejects.toThrow("phạm vi");
    expect(prisma.automaticAttendanceRule.create).not.toHaveBeenCalled();
  });
  it("blocks overlapping intervals and scopes delete", async () => {
    const { service, prisma, rule } = setup();
    prisma.automaticAttendanceRule.findMany.mockResolvedValueOnce([rule]);
    await expect(service.create(user,[{employeeId:"e1",startDate:"2026-12-02",endDate:"2026-12-03"}])).rejects.toThrow("trùng ngày");
    expect(prisma.automaticAttendanceRule.create).not.toHaveBeenCalled();
    prisma.automaticAttendanceRule.findFirst.mockResolvedValueOnce(null);
    await expect(service.remove(user,"other")).rejects.toThrow("Không tìm thấy");
  });
});

describe("automatic attendance DTO", () => {
  it("accepts existing non-UUID employee identifiers", async () => {
    const { validate } = await import("class-validator");
    const { AutomaticAttendanceRowDto } = await import("./automatic-attendance.dto");
    expect(await validate(Object.assign(new AutomaticAttendanceRowDto(), { employeeId: "emp-001" }))).toHaveLength(0);
    expect(await validate(Object.assign(new AutomaticAttendanceRowDto(), { employeeId: "" }))).not.toHaveLength(0);
  });
});

describe("automatic attendance bulk operation",()=>{
  it("checks every row and refuses the entire selection if one is outside scope",async()=>{
    const {service,prisma,rule}=setup();
    prisma.automaticAttendanceRule.findFirst.mockResolvedValueOnce(rule).mockResolvedValueOnce(null);
    await expect(service.removeMany(user,["r1","outside"])).rejects.toThrow("Không tìm thấy");
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.automaticAttendanceRule.delete).not.toHaveBeenCalled();
  });
  it("sorts the complete authorized result before pagination",async()=>{
    const {service,prisma}=setup();
    await service.list(user,{sort:"fullName",order:"desc",page:3,limit:5});
    expect(prisma.automaticAttendanceRule.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{AND:[{employee:{departmentId:"d1"}}]},skip:10,take:5,orderBy:[{employee:{fullName:"desc"}},{id:"asc"}]}));
  });
  it("keeps actual scope outside OR filters",async()=>{
    const {service,prisma}=setup();
    await service.list(user,{q:"QA",jobTitleId:"j",match:"or"});
    expect(prisma.automaticAttendanceRule.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{AND:[{employee:{departmentId:"d1"}},{OR:expect.any(Array)}]}}));
  });
});
