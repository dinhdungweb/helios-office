import { type ExecutionContext, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PermissionGuard } from "../auth/permission.guard";
import type { AuthenticatedUser } from "../auth/auth.types";
import { LeavePolicyController } from "../leave/leave-policy.controller";
import { LeaveReportController } from "../leave/leave-report.controller";
import { LeaveReportService } from "../leave/leave-report.service";
import { LEAVE_MANAGE_PERMISSION } from "../leave/leave-balances.service";
import { AttendanceDevicesController } from "./attendance-devices.controller";
import { DEVICE_MANAGE_PERMISSION } from "./attendance-devices.service";
import { AttendanceTemplateController } from "./attendance-template.controller";
import { AutomaticAttendanceController } from "./automatic-attendance.controller";
import { ATTENDANCE_SETUP_PERMISSION } from "./automatic-attendance.permissions";
import { AttendanceReportsController } from "./attendance-reports.controller";
import { AttendanceReportsService } from "./attendance-reports.service";
import { ATTENDANCE_REPORTS } from "./attendance-reports";
import { deviceFilterFacts } from "./device-filter";

const read = "permission.attendance.view";
const requests = "permission.requests.view";
const subject = (...effectivePermissionKeys: string[]) => ({
  account: { id: "u", employeeId: "e", accountStatus: "active", effectivePermissionKeys }
}) as AuthenticatedUser;

describe("AT-32/34/35/37/38/39 permission boundaries", () => {
  const routes = [
    [AttendanceDevicesController, "findAll", DEVICE_MANAGE_PERMISSION, read],
    [LeaveReportController, "list", requests, read],
    [LeaveReportController, "histories", LEAVE_MANAGE_PERMISSION, requests],
    [LeaveReportController, "importDetail", LEAVE_MANAGE_PERMISSION, requests],
    [LeaveReportController, "save", LEAVE_MANAGE_PERMISSION, requests],
    [LeavePolicyController, "get", LEAVE_MANAGE_PERMISSION, requests],
    [LeavePolicyController, "save", LEAVE_MANAGE_PERMISSION, requests],
    [AttendanceTemplateController, "report", read, requests],
    [AutomaticAttendanceController, "list", read, requests],
    [AutomaticAttendanceController, "options", ATTENDANCE_SETUP_PERMISSION, read],
    [AttendanceReportsController, "catalog", read, requests],
    [AttendanceReportsController, "report", read, requests],
    [AttendanceReportsController, "setViewers", ATTENDANCE_SETUP_PERMISSION, read]
  ] as const;
  for (const [controller, method, grant, unrelated] of routes) {
    it(controller.name + "." + method + " checks effective grants", async () => {
      const handler = Reflect.get(controller.prototype, method);
      expect(handler).toBeInstanceOf(Function);
      const ctx = { getClass: () => controller, getHandler: () => handler,
        switchToHttp: () => ({ getRequest: () => ({ user: subject() }) }) } as unknown as ExecutionContext;
      const permissions: string[] = [];
      const guard = new PermissionGuard(new Reflector(), {
        userAccount: { findUnique: async () => ({ accountStatus: "active", adminRole: "user",
          permissionGroup: { status: "active", permissions } }) },
        permissionDefinition: { findMany: async () => [grant, unrelated].map(key => ({ key })) }
      } as never);
      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
      permissions.push(unrelated);
      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
      permissions.push(grant);
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
    });
  }

  it("scopes device counts and filters before the aggregation", async () => {
    const query = jest.fn().mockResolvedValue([]);
    const db = { $queryRaw: query } as never;
    await deviceFilterFacts(db, ["m"], { level:"self", employeeIds:[], departmentIds:[] });
    expect(query).not.toHaveBeenCalled();
    await deviceFilterFacts(db, ["m"], { level:"department", employeeIds:["e"], departmentIds:["d"] });
    const sql = query.mock.calls[0][0];
    expect(sql.values).toEqual(["m", "e", "d"]);
    expect(sql.text).toMatch(/AND \("employeeId" IN .* OR .*SELECT "id" FROM "Employee".*GROUP BY/s);
  });

  it("does not extend company-wide leave read rights to adjustments or policy", async () => {
    const resolve = async (_user: unknown, grants: string[]) => grants.length === 1
      ? { level:"department", employeeIds:["e"], departmentIds:["d"] } : { level:"company" };
    const service = new LeaveReportService({} as never, {resolve} as never, {} as never, {} as never);
    jest.spyOn(service, "load").mockResolvedValue(["e","team","other"].map(id => ({
      employee: { id, department: { id: id === "team" ? "d" : "other" } }
    })) as never);
    await expect(service.list(subject(requests), {})).resolves.toMatchObject({ canConfigurePolicy:false, adjustableIds:[] });
    await expect(service.list(subject(requests, LEAVE_MANAGE_PERMISSION), {})).resolves.toMatchObject({
      total:3, canConfigurePolicy:false, adjustableIds:["e","team"]
    });
  });

  it("AT-39 Trial 13155 hides all ten empty reports and blocks direct and export queries", async () => {
    const db = {
      $transaction: (reads: Promise<unknown>[]) => Promise.all(reads),
      employee: { findUnique: async () => null },
      attendanceReportViewer: { findMany: async () => [] },
      attendanceReportViewerGroup: { findMany: async () => [] },
    };
    const timezone = jest.fn();
    const reader = subject(read);
    const service = new AttendanceReportsService(db as never,
      { resolve: async () => ({ level: "department" }) } as never, {} as never, { timezone } as never);
    expect((await service.catalog(reader)).items).toEqual([]);
    for (const {key} of ATTENDANCE_REPORTS) {
      await expect(service.report(reader, key, {})).rejects.toThrow(ForbiddenException);
    }
    expect(timezone).not.toHaveBeenCalled();
  });

  it("rechecks report groups on move and denies detail before loading calculations", async () => {
    const person = {status:"active", departmentId:"d", department:{status:"active"}, userAccount:{id:"u",accountStatus:"active"}};
    const db = {
      $transaction: (reads: Promise<unknown>[]) => Promise.all(reads),
      employee: { findUnique: async () => person },
      attendanceReportViewer: { findMany: async () => [{reportKey:"early", employee:{id:"other"},employeeId:"other"}] },
      attendanceReportViewerGroup: { findMany: async () => [{reportKey:"early", groupKey:"@department:d", label:"QA",category:"Phòng ban"}] }
    };
    const timezone = jest.fn();
    const service = new AttendanceReportsService(db as never, {resolve:async()=>({level:"department"})} as never,
      {} as never, {timezone} as never);
    const reader = subject(read, ATTENDANCE_SETUP_PERMISSION);
    const result = await service.catalog(reader);
    expect(result.canManage).toBe(false);
    expect(result.people).toEqual([]);
    expect(result.items.find(r=>r.key==="early")?.viewers.map(v=>v.id)).toEqual(["@department:d"]);
    await expect(service.setViewers(reader,"early",[],[])).rejects.toThrow(ForbiddenException);
    person.departmentId = "new";
    expect((await service.catalog(reader)).items.some(r=>r.key==="early")).toBe(false);
    await expect(service.report(reader,"early",{})).rejects.toThrow(ForbiddenException);
    expect(timezone).not.toHaveBeenCalled();
  });
});

it("intersects relative grants with data scope for rows, totals and filter options", async () => {
  const employee = {status:"active",departmentId:"home",department:{status:"active"},
    positionId:"p",position:{status:"active"},userAccount:{id:"u",accountStatus:"active"}};
  const group = {reportKey:"work-time",groupKey:"@positionRelative:p:department"};
  const findMany = jest.fn().mockResolvedValue([]);
  const count = jest.fn().mockResolvedValue(0);
  const db = {
    $transaction: (reads: Promise<unknown>[]) => Promise.all(reads),
    employee: {findUnique: async () => employee, findMany, count},
    department: {findMany: async () => [{id:"home"},{id:"other"}]},
    attendanceReportViewer: {findMany: async () => []},
    attendanceReportViewerGroup: {findMany: async () => [group]}
  };
  const within = {id:{in:["e"]}};
  const service = new AttendanceReportsService(db as never,
    {resolve:async()=>({level:"self"}),employeeWhere:()=>within} as never, {} as never,
    {timezone:async()=>"Asia/Ho_Chi_Minh"} as never);
  const query = {from:"2026-12-01",to:"2026-12-17",departmentId:"other"};
  // Assert the query boundaries independently of any report builder.
  const stop = new Error("stop at count");
  count.mockRejectedValueOnce(stop);
  await expect(service.report(subject(read),"work-time",query)).rejects.toBe(stop);
  const boundary = {departmentId:{in:["home"]}};
  expect(findMany.mock.calls[0][0].where.AND).toEqual(expect.arrayContaining([within,boundary,{departmentId:"other"}]));
  expect(count.mock.calls[0][0].where).toEqual(findMany.mock.calls[0][0].where);
});
