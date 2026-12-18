import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";
import {
  COMPANY_ATTENDANCE_TEMPLATE_ID,
  COMPANY_ATTENDANCE_TEMPLATE_NAME,
  ensureCompanyAttendanceTemplate
} from "./attendance-template-bootstrap";
import { DEFAULT_ATTENDANCE_TEMPLATE_COLUMNS } from "./attendance-template-columns";
import { attendanceTemplateBounds, templateGroupWhere } from "./attendance-template-rules";

function setup() {
  const findFirst = jest.fn().mockResolvedValue(null);
  const create = jest.fn(async ({ data }: { data: Prisma.AttendanceTemplateCreateInput }) => data);
  const tx = {
    attendanceTemplate: { findFirst, create },
    auditLog: { create: jest.fn() },
    $executeRaw: jest.fn()
  };
  const prisma = {
    attendanceTemplate: { findFirst },
    $transaction: jest.fn((work: (transaction: typeof tx) => Promise<void>) => work(tx))
  };
  return { run: () => ensureCompanyAttendanceTemplate(prisma as unknown as PrismaService), prisma, tx };
}

describe("company attendance template at API startup", () => {
  it("creates one editable calendar-month template with dynamic membership and one system audit", async () => {
    const { run, tx } = setup();
    await run();
    const { data } = tx.attendanceTemplate.create.mock.calls[0][0];
    expect(data).toMatchObject({
      id: COMPANY_ATTENDANCE_TEMPLATE_ID,
      name: COMPANY_ATTENDANCE_TEMPLATE_NAME,
      createdById: "system",
      active: true,
      literalCells: true,
      displayColumns: DEFAULT_ATTENDANCE_TEMPLATE_COLUMNS,
      subjectMode: "criteria"
    });
    expect(templateGroupWhere(data.criteriaGroups)).toEqual({ OR: [{ AND: [{ NOT: { id: "" } }] }] });
    expect(attendanceTemplateBounds("2024-02", {
      fromDay: data.fromDay, toDay: data.toDay, endNextMonth: Boolean(data.endNextMonth),
      effectiveFrom: new Date(data.effectiveFrom), effectiveTo: null
    })).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: {
      actorId: null, actorAccountId: null, action: "attendance_template.create",
      entityType: "AttendanceTemplate", entityId: data.id,
      afterValue: expect.objectContaining({ id: data.id, name: data.name })
    } });

    tx.attendanceTemplate.findFirst.mockResolvedValue({ id: data.id });
    await run();
    expect(tx.attendanceTemplate.create).toHaveBeenCalledTimes(1);
    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it("leaves an existing template untouched regardless of name, owner or status", async () => {
    const { run, prisma, tx } = setup();
    prisma.attendanceTemplate.findFirst.mockResolvedValue({ id: "custom" });
    await run();
    expect(prisma.attendanceTemplate.findFirst).toHaveBeenCalledWith({ select: { id: true } });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it("rechecks after acquiring the write lock when another instance got there first", async () => {
    const { run, tx } = setup();
    tx.$executeRaw.mockImplementationOnce(() => {
      tx.attendanceTemplate.findFirst.mockResolvedValue({ id: "other" });
    });
    await run();
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.attendanceTemplate.create).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it("propagates audit failures to abort the transaction", async () => {
    const { run, tx } = setup();
    tx.auditLog.create.mockRejectedValueOnce(new Error("audit failed"));
    await expect(run()).rejects.toThrow("audit failed");
  });
});
