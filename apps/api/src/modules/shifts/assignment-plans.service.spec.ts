jest.mock("jose", () => ({}));
import { AssignmentPlansService } from "./assignment-plans.service";
const config = {kind:"individual",category:"regular",mode:"fixed",from:"2026-12-07",to:"2026-12-07",cycle:3,conditions:[],rows:[{employeeIds:["qa"],date:"2026-12-07",slots:{fixed:["a"]}}],fileIds:[]};
function setup() {
 const saved={id:"p",active:true,title:"QA",config,scope:{level:"company"},from:new Date("2026-12-07"),to:new Date("2026-12-07"),createdById:"admin",createdAt:new Date(),updatedAt:new Date("2026-12-05")};
 const prisma={employee:{findMany:jest.fn().mockResolvedValue([{id:"qa"}])},department:{findMany:jest.fn().mockResolvedValue([{id:"dep"}])},jobPosition:{findMany:jest.fn().mockResolvedValue([{id:"pos"}])},jobTitle:{findMany:jest.fn().mockResolvedValue([])},shift:{findMany:jest.fn().mockResolvedValue([{id:"a",startMinute:480,endMinute:720}])},storedFile:{count:jest.fn().mockResolvedValue(0),findMany:jest.fn().mockResolvedValue([])},attendancePolicy:{findUnique:jest.fn().mockResolvedValue({timezone:"Asia/Ho_Chi_Minh",shiftCreateAheadDays:null,shiftEditWindowDays:null})},attendancePeriod:{findFirst:jest.fn().mockResolvedValue(null)},shiftAssignmentPlan:{findFirst:jest.fn().mockResolvedValue(null),findUnique:jest.fn().mockResolvedValue(saved),create:jest.fn().mockResolvedValue(saved),updateMany:jest.fn().mockResolvedValue({count:1}),deleteMany:jest.fn().mockResolvedValue({count:1}),findUniqueOrThrow:jest.fn().mockResolvedValue(saved)},shiftPlanApprovalLink:{deleteMany:jest.fn().mockResolvedValue({count:1})},auditLog:{create:jest.fn().mockResolvedValue({})},$transaction:jest.fn()};
 prisma.$transaction.mockImplementation(async fn=>fn(prisma));
 const scopes={resolve:jest.fn().mockResolvedValue({level:"company"}),employeeWhere:()=>({})};const recalc={request:jest.fn().mockResolvedValue(null)};const periods={assertOpen:jest.fn().mockResolvedValue(undefined)};
 const approvals={requiresApproval:jest.fn().mockResolvedValue(false),start:jest.fn().mockResolvedValue([]),dispatch:jest.fn().mockResolvedValue(undefined),cancelForDelete:jest.fn().mockResolvedValue(undefined),restart:jest.fn().mockResolvedValue([]),approveOpenStep:jest.fn().mockResolvedValue(undefined),withdraw:jest.fn().mockResolvedValue({})};
 const service=new AssignmentPlansService(prisma as never,scopes as never,{contextFields:()=>({})} as never,recalc as never,periods as never,approvals as never);
 return {prisma,scopes,recalc,approvals,service};
}
const user={account:{id:"admin",employeeId:null}} as never;
describe("AT-31 plans persistence",()=>{
 it("persists config and audit atomically then recalculates",async()=>{const {service,prisma,recalc}=setup();expect(await service.save(user,"QA",config)).toMatchObject({id:"p"});expect(prisma.shiftAssignmentPlan.create).toHaveBeenCalled();expect(prisma.auditLog.create).toHaveBeenCalledWith({data:expect.objectContaining({action:"shift_plan.create",entityId:"p"})});expect(recalc.request).toHaveBeenCalled();});
 it("rejects out-of-scope people before writing",async()=>{const {service,prisma}=setup();prisma.employee.findMany.mockResolvedValue([]);await expect(service.save(user,"QA",config)).rejects.toThrow("phạm vi");expect(prisma.$transaction).not.toHaveBeenCalled();});
 it("rejects archived shifts and foreign attachments",async()=>{const a=setup();a.prisma.shift.findMany.mockResolvedValue([]);await expect(a.service.save(user,"QA",config)).rejects.toThrow("hoạt động");const b=setup();await expect(b.service.save(user,"QA",{...config,fileIds:["foreign"]})).rejects.toThrow("Đính kèm");});
 it("rejects overlapping shifts and locked periods",async()=>{const a=setup();a.prisma.shift.findMany.mockResolvedValue([{id:"a",startMinute:480,endMinute:720},{id:"b",startMinute:660,endMinute:900}]);await expect(a.service.save(user,"QA",{...config,rows:[{...config.rows[0],slots:{fixed:["a","b"]}}]})).rejects.toThrow("trùng giờ");const b=setup();b.prisma.attendancePeriod.findFirst.mockResolvedValue({month:"2026-12"} as never);await expect(b.service.save(user,"QA",config)).rejects.toThrow("chốt");});
 it("refuses a stale edit and checks version again inside transaction",async()=>{const a=setup();a.prisma.shiftAssignmentPlan.findUnique.mockResolvedValue({...await a.prisma.shiftAssignmentPlan.findUnique(),active:false,withdrawnAt:new Date()});await expect(a.service.save(user,"QA",config,"p","2026-12-04T00:00:00.000Z")).rejects.toThrow("Tải lại");const b=setup();b.prisma.shiftAssignmentPlan.findUnique.mockResolvedValue({...await b.prisma.shiftAssignmentPlan.findUnique(),active:false,withdrawnAt:new Date()});b.prisma.shiftAssignmentPlan.updateMany.mockResolvedValue({count:0});await expect(b.service.save(user,"QA",config,"p","2026-12-05T00:00:00.000Z")).rejects.toThrow("Tải lại");expect(b.prisma.auditLog.create).not.toHaveBeenCalled();});
 it("honors the existing create-ahead policy for an open end",async()=>{const {service,prisma}=setup();prisma.attendancePolicy.findUnique.mockResolvedValue({timezone:"Asia/Ho_Chi_Minh",shiftCreateAheadDays:14,shiftEditWindowDays:null} as never);await expect(service.save(user,"QA",{...config,mode:"weekly",to:null,rows:[{...config.rows[0],slots:{mon:["a"]}}]})).rejects.toThrow("giới hạn");});
});

it("AT-31 refuses an individual fixed date before employment",async()=>{
 const {service,prisma}=setup();prisma.employee.findMany.mockResolvedValue([{id:"qa",startDate:new Date("2027-01-01"),endDate:null}] as never);
 await expect(service.save(user,"QA",config)).rejects.toThrow("thời gian làm việc");expect(prisma.$transaction).not.toHaveBeenCalled();
});

it("holds a new plan outside the schedule until its configured workflow applies it", async () => {
  const { service, prisma, approvals, recalc } = setup();
  approvals.requiresApproval.mockResolvedValue(true);
  await expect(service.save(user, "QA", config)).resolves.toMatchObject({ id: "p", recalc: null });
  expect(prisma.shiftAssignmentPlan.create).toHaveBeenCalledWith({ data: expect.objectContaining({ active: false }) });
  expect(approvals.start).toHaveBeenCalled();
  expect(approvals.dispatch).toHaveBeenCalled();
  expect(recalc.request).not.toHaveBeenCalled();
});

describe("AT-58 xóa phiếu phân ca", () => {
  const stale = { id: "p", active: false, title: "QA", config, scope: { level: "company" }, from: new Date("2026-12-07"), to: new Date("2026-12-07"), createdById: "admin", createdAt: new Date(), updatedAt: new Date("2026-12-05"), supersedesId: null, withdrawnAt: new Date("2026-12-06"), approvalLink: null };

  function deletable() {
    const parts = setup();
    parts.prisma.shiftAssignmentPlan.findUnique.mockResolvedValue(stale as never);
    parts.prisma.shiftAssignmentPlan.findFirst.mockResolvedValue(null);
    return parts;
  }

  it("xóa phiếu chưa duyệt và ghi audit", async () => {
    const { service, prisma } = deletable();
    await expect(service.remove(user, "p", "2026-12-05T00:00:00.000Z")).resolves.toEqual({ id: "p", deleted: true });
    expect(prisma.shiftAssignmentPlan.deleteMany).toHaveBeenCalledWith({ where: { id: "p", active: false, updatedAt: stale.updatedAt } });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "shift_plan.delete", entityId: "p" }) });
  });

  it("từ chối phiếu đang áp dụng và phiếu đã có bản sửa", async () => {
    const a = deletable();
    a.prisma.shiftAssignmentPlan.findUnique.mockResolvedValue({ ...stale, active: true } as never);
    await expect(a.service.remove(user, "p", "2026-12-05T00:00:00.000Z")).rejects.toThrow("hoàn duyệt");
    const b = deletable();
    b.prisma.shiftAssignmentPlan.findFirst.mockResolvedValue({ id: "newer" } as never);
    await expect(b.service.remove(user, "p", "2026-12-05T00:00:00.000Z")).rejects.toThrow("bản gốc");
    expect(b.prisma.shiftAssignmentPlan.deleteMany).not.toHaveBeenCalled();
  });

  it("từ chối phiên bản cũ và hủy quy trình đang mở trước khi xóa", async () => {
    const a = deletable();
    a.prisma.shiftAssignmentPlan.findUnique.mockResolvedValue({ ...stale, approvalLink: { requestId: "r", request: { id: "r", status: "approved" } } } as never);
    await expect(a.service.remove(user, "p", "2026-12-05T00:00:00.000Z")).rejects.toThrow("đã duyệt");
    const b = deletable();
    b.prisma.shiftAssignmentPlan.findUnique.mockResolvedValue({ ...stale, approvalLink: { requestId: "r", request: { id: "r", status: "pending" } } } as never);
    await expect(b.service.remove(user, "p", "2026-12-05T00:00:00.000Z")).resolves.toEqual({ id: "p", deleted: true });
    expect(b.approvals.cancelForDelete).toHaveBeenCalledWith(user, "r", "QA");
    expect(b.prisma.shiftPlanApprovalLink.deleteMany).toHaveBeenCalledWith({ where: { planId: "p" } });
  });

  it("từ chối khi phiên bản trên màn hình đã cũ", async () => {
    const { service, prisma } = deletable();
    await expect(service.remove(user, "p", "2026-12-04T00:00:00.000Z")).rejects.toThrow("Tải lại");
    expect(prisma.shiftAssignmentPlan.deleteMany).not.toHaveBeenCalled();
  });
});

describe("AT-58 Thêm tài liệu và Loại phân ca", () => {
  it("adds files to an approved slip without moving the date that orders overlapping slips", async () => {
    const { service, prisma, recalc } = setup();
    const plan = await prisma.shiftAssignmentPlan.findUnique();
    prisma.shiftAssignmentPlan.findUniqueOrThrow.mockResolvedValue({ ...plan, config: { ...config, fileIds: ["old"] } });
    prisma.storedFile.count.mockResolvedValue(1);
    await expect(service.addFiles(user, "p", ["old", "new", "new"])).resolves.toEqual({ id: "p", fileCount: 2 });
    expect(prisma.storedFile.count).toHaveBeenCalledWith({ where: expect.objectContaining({ id: { in: ["new"] }, uploadedById: "admin" }) });
    expect(prisma.shiftAssignmentPlan.updateMany).toHaveBeenCalledWith({
      where: { id: "p", updatedAt: plan.updatedAt }, data: { config: expect.objectContaining({ fileIds: ["old", "new"] }), updatedAt: plan.updatedAt }
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "shift_plan.add_files" }) });
    expect(recalc.request).not.toHaveBeenCalled();
  });

  it("refuses foreign files and a slip whose revision is waiting", async () => {
    const a = setup();
    await expect(a.service.addFiles(user, "p", ["foreign"])).rejects.toThrow("Đính kèm");
    const b = setup();
    b.prisma.shiftAssignmentPlan.findFirst.mockResolvedValue({ id: "revision" });
    await expect(b.service.addFiles(user, "p", ["new"])).rejects.toThrow("bản sửa");
    expect(b.prisma.shiftAssignmentPlan.updateMany).not.toHaveBeenCalled();
  });

  it("keeps the origin given at creation and ignores one claimed in the config", async () => {
    const saved = (prisma: ReturnType<typeof setup>["prisma"]) => prisma.shiftAssignmentPlan.create.mock.calls[0][0].data.config;
    const a = setup();
    await a.service.save(user, "QA", { ...config, source: "import" });
    expect(saved(a.prisma)).not.toHaveProperty("source");
    const b = setup();
    await b.service.save(user, "QA", { ...config }, undefined, undefined, { source: "import" });
    expect(saved(b.prisma)).toMatchObject({ source: "import" });
  });

  it("stops a form that would drop a file added after it was opened", async () => {
    const { service, prisma } = setup();
    const plan = await prisma.shiftAssignmentPlan.findUnique();
    prisma.shiftAssignmentPlan.findUnique.mockResolvedValue({ ...plan, active: false, withdrawnAt: new Date(), config: { ...config, fileIds: ["late"] } });
    await expect(service.save(user, "QA", { ...config }, "p", "2026-12-05T00:00:00.000Z", { openedFileIds: [] })).rejects.toThrow("tài liệu");
  });
});

describe("AT-58 sửa phiếu theo Trial", () => {
  const version = "2026-12-05T00:00:00.000Z";

  it("refuses an approved slip until it is withdrawn, with or without a workflow", async () => {
    for (const workflow of [true, false]) {
      const { service, prisma, approvals } = setup();
      approvals.requiresApproval.mockResolvedValue(workflow);
      await expect(service.save(user, "QA", { ...config }, "p", version)).rejects.toThrow("hoàn duyệt");
      expect(prisma.$transaction).not.toHaveBeenCalled();
    }
  });

  it("edits a withdrawn slip in place instead of creating a second one", async () => {
    const { service, prisma } = setup();
    const plan = await prisma.shiftAssignmentPlan.findUnique();
    prisma.shiftAssignmentPlan.findUnique.mockResolvedValue({ ...plan, active: false, withdrawnAt: new Date() });
    await service.save(user, "QA", { ...config }, "p", version);
    expect(prisma.shiftAssignmentPlan.updateMany).toHaveBeenCalledWith({ where: { id: "p", active: false, updatedAt: plan.updatedAt }, data: expect.objectContaining({ active: true, withdrawnAt: null }) });
    expect(prisma.shiftAssignmentPlan.create).not.toHaveBeenCalled();
  });

  const withRequest = async (status: string) => {
    const parts = setup();
    const plan = await parts.prisma.shiftAssignmentPlan.findUnique();
    const updatedAt = new Date(version);
    parts.prisma.shiftAssignmentPlan.findUnique.mockResolvedValue({ ...plan, active: status === "approved", updatedAt, withdrawnAt: null, approvalLink: { requestId: "r", request: { id: "r", status } } } as never);
    return { ...parts, updatedAt };
  };

  it("edits a waiting slip and starts its workflow over, even when the workflow was turned off since", async () => {
    const { service, prisma, approvals, recalc } = await withRequest("pending");
    await expect(service.save(user, "QA mới", { ...config }, "p", version)).resolves.toMatchObject({ id: "p", recalc: null });
    expect(prisma.shiftAssignmentPlan.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ title: "QA mới", active: false }) }));
    expect(approvals.restart).toHaveBeenCalledWith(prisma, expect.objectContaining({ id: "p" }), "r", user, "Sửa phiếu phân ca", undefined);
    expect(approvals.start).not.toHaveBeenCalled();
    expect(recalc.request).not.toHaveBeenCalled();
  });

  it("refuses to edit a rejected slip until it is withdrawn", async () => {
    const { service, prisma } = await withRequest("rejected");
    await expect(service.save(user, "QA", { ...config }, "p", version)).rejects.toThrow("hoàn duyệt");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("withdraws without a reason", async () => {
    const { service, approvals, updatedAt } = await withRequest("approved");
    await service.withdraw(user, "p", version);
    expect(approvals.withdraw).toHaveBeenCalledWith(user, "p", updatedAt, "");
    expect(() => service.withdraw(user, "p", "x")).toThrow("Tải lại");
  });

  it("approves a withdrawn slip as it is, past the edit window, and puts it back in force", async () => {
    const { service, prisma, approvals, recalc } = setup();
    const plan = await prisma.shiftAssignmentPlan.findUnique();
    prisma.attendancePolicy.findUnique.mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", shiftCreateAheadDays: null, shiftEditWindowDays: 0 } as never);
    prisma.shiftAssignmentPlan.findUnique.mockResolvedValueOnce({ ...plan, active: false, createdAt: new Date(0), withdrawnAt: new Date() }).mockResolvedValueOnce({ ...plan, active: false, createdAt: new Date(0), withdrawnAt: new Date() });
    await service.approve(user, "p", version);
    expect(prisma.shiftAssignmentPlan.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ title: "QA", active: true, withdrawnAt: null }) }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "shift_plan.approve" }) });
    expect(recalc.request).toHaveBeenCalled();
    expect(approvals.approveOpenStep).not.toHaveBeenCalled();
  });

  it("sends a withdrawn slip through its workflow and decides the step of whoever approved", async () => {
    const { service, prisma, approvals } = setup();
    const plan = await prisma.shiftAssignmentPlan.findUnique();
    const updatedAt = new Date(version);
    prisma.shiftAssignmentPlan.findUnique.mockResolvedValue({ ...plan, active: false, updatedAt, withdrawnAt: new Date(), approvalLink: { requestId: "r", request: { id: "r", status: "returned" } } } as never);
    Object.assign(approvals, { resubmit: jest.fn().mockResolvedValue([]) });
    await service.approve(user, "p", version, " Đồng ý ");
    expect(approvals.approveOpenStep).toHaveBeenCalledWith(user, "r", "Đồng ý");
  });

  it("does not approve a slip that is applied, waiting on a workflow or never withdrawn", async () => {
    await expect(setup().service.approve(user, "p", version)).rejects.toThrow("tải lại");
    const { service } = await withRequest("pending");
    await expect(service.approve(user, "p", version)).rejects.toThrow("tải lại");
  });
});
