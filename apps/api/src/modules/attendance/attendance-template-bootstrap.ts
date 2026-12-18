import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";
import { DEFAULT_ATTENDANCE_TEMPLATE_COLUMNS } from "./attendance-template-columns";

export const COMPANY_ATTENDANCE_TEMPLATE_ID = "00000000-0000-4000-8000-000000000001";
export const COMPANY_ATTENDANCE_TEMPLATE_NAME = "Bảng công toàn bộ công ty";

export async function ensureCompanyAttendanceTemplate(prisma: PrismaService) {
  // An inactive or private board is still an existing configuration.
  const anyBoard = { select: { id: true } } as const;
  if (await prisma.attendanceTemplate.findFirst(anyBoard)) return;

  await prisma.$transaction(async tx => {
    // Serialize first startup with other API instances and concurrent template creation.
    await tx.$executeRaw`LOCK TABLE "AttendanceTemplate" IN SHARE ROW EXCLUSIVE MODE`;
    if (await tx.attendanceTemplate.findFirst(anyBoard)) return;

    const template = await tx.attendanceTemplate.create({
      data: {
        id: COMPANY_ATTENDANCE_TEMPLATE_ID,
        name: COMPANY_ATTENDANCE_TEMPLATE_NAME,
        createdById: "system",
        active: true,
        fromDay: 1,
        toDay: 31,
        endNextMonth: false,
        effectiveFrom: new Date("2020-01-01"),
        subjectMode: "criteria",
        // All current and future employees have an ID. Report access remains scoped.
        criteriaGroups: [{ conditions: [{ field: "id", operator: "notEmpty", ids: [] }] }],
        literalCells: true,
        displayColumns: DEFAULT_ATTENDANCE_TEMPLATE_COLUMNS
      }
    });
    await tx.auditLog.create({
      data: {
        actorId: null,
        actorAccountId: null,
        action: "attendance_template.create",
        entityType: "AttendanceTemplate",
        entityId: template.id,
        afterValue: JSON.parse(JSON.stringify(template)) as Prisma.InputJsonValue
      }
    });
  });
}
