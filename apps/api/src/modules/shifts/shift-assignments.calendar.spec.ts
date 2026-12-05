import { BadRequestException, NotFoundException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { ShiftAssignmentsService } from "./shift-assignments.service";
import { CalendarAssignmentsDto } from "./shift-assignments.dto";
import type { AuthenticatedUser } from "../auth/auth.types";
jest.mock("jose", () => ({}));
const user = { sub: "qa", roles: [], claims: {}, account: { id: "qa", employeeId: "hr" } } as unknown as AuthenticatedUser;
const cell = { employeeId: "qa", date: "2026-12-13", shiftId: "hc" };
const dto = { title: "QA Phân ca", cells: [cell] };
function setup() {
  const prisma = {
    employee: { count: jest.fn().mockResolvedValue(1), findMany: jest.fn().mockResolvedValue([{ id: "qa", startDate: new Date("2020-01-01T00:00:00Z"), endDate: null, status: "working" }]) },
    shift: { count: jest.fn().mockResolvedValue(1) },
    attendancePolicy: { findUnique: jest.fn().mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh" }) },
    shiftAssignment: { findMany: jest.fn().mockResolvedValue([]), upsert: jest.fn().mockReturnValue(Promise.resolve({})) },
    $transaction: jest.fn().mockResolvedValue([]), auditLog: { create: jest.fn() }
  };
  const periods = { assertOpen: jest.fn().mockResolvedValue(undefined) };
  const recalc = { scheduleChanged: jest.fn() };
  const scope = { resolve: jest.fn().mockResolvedValue({}), employeeWhere: jest.fn().mockReturnValue({ departmentId: "qa-dept" }) };
  return { prisma, periods, recalc, service: new ShiftAssignmentsService(prisma as never, scope as never, { contextFields: () => ({}) } as never, recalc as never, periods as never) };
}
describe("AT-31 calendar assignment", () => {
  it("validates nested dates and missing shift IDs", async () => {
    const errors = await validate(plainToInstance(CalendarAssignmentsDto, { title: "QA", cells: [{ employeeId: "qa", date: "13/12/2026" }] }));
    expect(errors.some((error) => error.property === "cells" && error.children?.length)).toBe(true);
  });
  it("writes mixed cells in one transaction and audits/recalculates", async () => {
    const { service, prisma, recalc } = setup();
    await expect(service.calendar(user, { ...dto, cells: [cell, { ...cell, date: "2026-12-14", shiftId: null }] })).resolves.toEqual({ assigned: 2, employees: 1 });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.shiftAssignment.upsert.mock.calls[0][0].create).toMatchObject({ employeeId: "qa", shiftId: "hc", note: "QA Phân ca", createdById: "hr" });
    expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: "shift_assignment.calendar", afterValue: { written: 2 } });
    expect(recalc.scheduleChanged).toHaveBeenCalledWith(["qa"], ["2026-12-13", "2026-12-14"], "hr");
  });
  it("rejects scope and closed period violations before any write", async () => {
    const a = setup(); a.prisma.employee.count.mockResolvedValue(0);
    await expect(a.service.calendar(user, dto)).rejects.toBeInstanceOf(NotFoundException); expect(a.prisma.$transaction).not.toHaveBeenCalled();
    const b = setup(); b.periods.assertOpen.mockRejectedValue(new BadRequestException("Đã chốt"));
    await expect(b.service.calendar(user, dto)).rejects.toThrow("Đã chốt"); expect(b.prisma.$transaction).not.toHaveBeenCalled();
  });
  it("rejects duplicate cells, archived shifts and pre-employment dates", async () => {
    const a = setup(); await expect(a.service.calendar(user, { ...dto, cells: [cell, cell] })).rejects.toThrow("Một nhân sự");
    const b = setup(); b.prisma.shift.count.mockResolvedValue(0); await expect(b.service.calendar(user, dto)).rejects.toThrow("hoạt động");
    const c = setup(); await expect(c.service.calendar(user, { ...dto, cells: [{ ...cell, date: "2019-12-01" }] })).rejects.toThrow("thời gian làm việc");
    for (const s of [a, b, c]) expect(s.prisma.$transaction).not.toHaveBeenCalled();
  });
  it("keeps the edit window guard for existing assignments", async () => {
    const a = setup(); a.prisma.attendancePolicy.findUnique.mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", shiftEditWindowDays: 1 } as never);
    a.prisma.shiftAssignment.findMany.mockResolvedValue([{ ...cell, shiftId: null, date: new Date("2026-12-13T00:00:00Z"), createdAt: new Date("2020-01-01T00:00:00Z") }] as never);
    await expect(a.service.calendar(user, dto)).rejects.toThrow("quá hạn"); expect(a.prisma.$transaction).not.toHaveBeenCalled();
  });
});
