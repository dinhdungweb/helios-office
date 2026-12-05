import type { PrismaService } from "../../common/prisma/prisma.service";
import type { StoredPlan } from "./assignment-plan";
// One bounded DB read for each calculation/view, rather than materializing an arbitrary end date.
export async function loadAssignmentPlans(prisma: Pick<PrismaService, "shiftAssignmentPlan">, from: string, to: string): Promise<StoredPlan[]> {
  return prisma.shiftAssignmentPlan?.findMany({ where: { active: true, from: { lte: new Date(`${to}T00:00:00Z`) }, OR: [{ to: null }, { to: { gte: new Date(`${from}T00:00:00Z`) } }] }, orderBy: [{ updatedAt: "asc" }, { id: "asc" }] }) ?? [];
}
