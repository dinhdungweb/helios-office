import { NotFoundException } from "@nestjs/common";
import { AdminOverviewController } from "./admin-overview.controller";
import { PersonalOverviewService } from "./personal-overview.service";

describe("HR-47 administrative profile scope", () => {
  function fixture(manage = true, sensitive = false, outside = false) {
    const records = { access: jest.fn().mockResolvedValue({ canManage: manage, canViewSensitive: sensitive }) };
    const scope = {
      resolve: jest.fn().mockResolvedValue({ level: "department" }),
      assertEmployeeInScope: jest.fn(async () => {
        if (outside) throw new NotFoundException();
      }),
    };
    const overview = { read: jest.fn().mockResolvedValue("ok") };
    const indicators = { read: jest.fn().mockResolvedValue("ok") };
    return {
      api: new AdminOverviewController(records as never, scope as never, overview as never, indicators as never),
      indicators,
      scope,
      overview,
    };
  }
  const user = {
    account: { id: "viewer", employeeId: "viewer-staff", effectivePermissionKeys: ["permission.attendance.view"] },
  } as never;
  it("denies outsiders before looking up the record's aggregates", async () => {
    const { api, overview } = fixture(false);
    await expect(api.summary(user, "target")).rejects.toThrow(NotFoundException);
    expect(overview.read).not.toHaveBeenCalled();
  });
  it("uses the target's id, preserving the viewer and separate field permissions", async () => {
    const { api, scope, overview } = fixture();
    await api.summary(user, "target");
    expect(scope.assertEmployeeInScope).toHaveBeenCalledWith({ level: "department" }, "target");
    expect(overview.read).toHaveBeenCalledWith(user, "target", { attendance: true, sensitive: false });
  });
  it("does not expand a narrower attendance scope with HR rights", async () => {
    const { api, overview } = fixture(true, true, true);
    await api.summary(user, "target");
    expect(overview.read).toHaveBeenCalledWith(user, "target", { attendance: false, sensitive: true });
  });
  it("checks both scopes before reading any selected board", async () => {
    const denied = fixture(true, false, true);
    await expect(denied.api.indicators(user, "target", {})).rejects.toThrow(NotFoundException);
    expect(denied.indicators.read).not.toHaveBeenCalled();
    const { api, indicators } = fixture();
    await api.indicators(user, "target", { boardId: "board" });
    expect(indicators.read).toHaveBeenCalledWith(user, { boardId: "board" }, "target");
  });
  it("omits custom fields and attendance queries without the respective permissions", async () => {
    const fields = { values: jest.fn() };
    const none = { findMany: jest.fn().mockResolvedValue([]) };
    const db = {
      attendancePolicy: {
        findUniqueOrThrow: async () => ({ personalTimesheetMonths: 2, timezone: "Asia/Ho_Chi_Minh" }),
      },
      trainingEnrollment: none,
      workflowRunTask: none,
      assetAssignment: none,
    };
    const service = new PersonalOverviewService(db as never, fields as never);
    const res = await service.read(user, "target", { attendance: false, sensitive: false });
    expect(fields.values).not.toHaveBeenCalled();
    expect(res.attendance).toEqual([]);
    expect(res.canReadAttendance).toBe(false);
    expect(res.figures.assets).toBeNull();
  });
});
