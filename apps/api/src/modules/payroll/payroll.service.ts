import { Injectable } from "@nestjs/common";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { payrollAmounts } from "./payroll-money";
import { payrollViewerPolicy } from "./payroll-viewer-policy";

@Injectable()
export class PayrollService {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService, private readonly pii: PiiCipherService) {}

  async findCycles(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user, ["permission.payroll.view", "permission.payroll.manage"]);
    const access = this.scopes.viaEmployee(scope);
    const cycles = await this.prisma.payrollCycle.findMany({
      where: { deletedAt: null, ...(scope.level === "company" ? {} : { OR: [{ items: { some: access } }, { members: { some: access } }] }) },
      omit: { importFingerprint: true, calculationOutputs: true, deletedAt: true },
      include: {
        items: {
          where: access,
          omit: { importedDataCipher: true, calculationCipher: true, fieldNotesCipher: true },
          include: {
            employee: {
              select: {
                id: true,
                code: true,
                fullName: true
              }
            }
          }
        }
      },
      orderBy: { periodStart: "desc" }
    });
    const policy = await payrollViewerPolicy(this.prisma, user, cycles.map(row => row.configuration));
    const filtered = await Promise.all(cycles.map(async cycle => {
      const where = policy(cycle.configuration);
      if (!where) return cycle;
      const allowed = await this.prisma.employee.findMany({ where: { AND: [where, this.scopes.employeeWhere(scope), { OR: [
        { payrollCycleMemberships: { some: { payrollCycleId: cycle.id } } }, { payrollItems: { some: { payrollCycleId: cycle.id } } }
      ] }] }, select: { id: true } });
      if (!allowed.length) return null;
      const ids = new Set(allowed.map(employee => employee.id));
      return { ...cycle, items: cycle.items.filter(item => ids.has(item.employee.id)) };
    }));
    return filtered.filter((cycle): cycle is NonNullable<typeof cycle> => cycle !== null).map(({ items, configuration, ...cycle }) => {
      void configuration; // Keep assignments private, as before the row policy was introduced.
      return ({
      ...cycle,
      _count: { items: items.length },
      items: items.map(({ amountsCipher, ...item }) => {
        const { gross, net } = payrollAmounts(this.pii, { amountsCipher, ...item });
        return { ...item, grossAmount: gross, netAmount: net };
      })
    }); });
  }

  getWorkflow() {
    return {
      name: "Payroll v1",
      steps: ["create_cycle", "lock_attendance", "calculate_draft", "hr_review", "leadership_approval", "publish_payslips"],
      currentStep: "hr_review"
    };
  }
}
