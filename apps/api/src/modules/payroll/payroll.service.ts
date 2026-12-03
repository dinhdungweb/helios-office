import { Injectable } from "@nestjs/common";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { payrollAmounts } from "./payroll-money";

@Injectable()
export class PayrollService {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService, private readonly pii: PiiCipherService) {}

  async findCycles(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user, ["permission.payroll.view", "permission.payroll.manage"]);
    const access = this.scopes.viaEmployee(scope);
    const cycles = await this.prisma.payrollCycle.findMany({
      where: { deletedAt: null, ...(scope.level === "company" ? {} : { OR: [{ items: { some: access } }, { members: { some: access } }] }) },
      omit: { importFingerprint: true, calculationOutputs: true, configuration: true, deletedAt: true },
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
    return cycles.map(({ items, ...cycle }) => ({
      ...cycle,
      _count: { items: items.length },
      items: items.map(({ amountsCipher, ...item }) => {
        const { gross, net } = payrollAmounts(this.pii, { amountsCipher, ...item });
        return { ...item, grossAmount: gross, netAmount: net };
      })
    }));
  }

  getWorkflow() {
    return {
      name: "Payroll v1",
      steps: ["create_cycle", "lock_attendance", "calculate_draft", "hr_review", "leadership_approval", "publish_payslips"],
      currentStep: "hr_review"
    };
  }
}
