import type { Prisma } from "@prisma/client";
import type { AuditService } from "../../common/audit/audit.service";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import type { PrismaService } from "../../common/prisma/prisma.service";
import { decodeLevel, gradeBaseField, gradeComponentId } from "./salary-grade-rules";

export const gradePicker = {
  id: true, name: true, code: true, editable: true, kind: true, baseAmount: true, levels: { orderBy: { level: "asc" } }
} satisfies Prisma.SalaryGradeSelect;

export function gradeScale({ baseAmount, levels, ...grade }: Prisma.SalaryGradeGetPayload<{ select: typeof gradePicker }>, pii: PiiCipherService) {
  return {
    ...grade,
    ...(baseAmount != null && { baseAmount: pii.decryptAmount(baseAmount, gradeBaseField) }),
    levels: levels.map(row => decodeLevel(row, pii))
  };
}

// Callers authorize the employee, salary access and position before requesting the scale.
export async function readGradeChoices(
  prisma: PrismaService, pii: PiiCipherService, audit: AuditService,
  actorId: string | null, employeeId: string, positionId: string
) {
  const [grades, componentId] = await Promise.all([
    prisma.salaryGrade.findMany({
      where: { status: "active", positions: { some: { positionId, position: { status: "active" } } } },
      select: gradePicker, orderBy: { codeKey: "asc" }
    }),
    gradeComponentId(prisma)
  ]);
  await prisma.auditLog.create({
    data: {
      ...audit.contextFields(), actorId, action: "salary_grade.view",
      entityType: "Employee", entityId: employeeId, afterValue: { positionId }
    }
  });
  return { items: grades.map(row => gradeScale(row, pii)), componentId };
}
