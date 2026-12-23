import { Controller, ForbiddenException, Get, Header, Param, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { IsIn } from "class-validator";
import { PrismaService } from "../../common/prisma/prisma.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { AuditService } from "../../common/audit/audit.service";
import { EmployeeRecordsService } from "../employee-records/employee-records.service";
import { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { decodeHistory } from "./profile-import-history";

class HistoryQuery {
  @IsIn(["work", "insurance", "allowances"])
  tab!: "work" | "insurance" | "allowances";
}

@ApiTags("employees")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("employees/:id")
export class ImportedHistoryController {
  constructor(
    private readonly db: PrismaService,
    private readonly pii: PiiCipherService,
    private readonly records: EmployeeRecordsService,
    private readonly salary: SalaryProfilesService,
    private readonly audit: AuditService,
  ) {}
  @Get("imported-history")
  @Header("Cache-Control", "private, no-store")
  async list(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Query() query: HistoryQuery) {
    const personal = await this.records.access(user, id);
    if (!personal.canViewSensitive || !personal.canView) throw new ForbiddenException();
    const sections = query.tab === "work" ? ["employment", "concurrent"] : [query.tab];
    if (query.tab !== "work" && !(await this.salary.access(user, id)).canView) throw new ForbiddenException();
    const entries = await this.db.employeeImportedHistory.findMany({
      where: { employeeId: id, section: { in: sections } },
    });
    const result = entries.map((e) => ({
      section: e.section,
      rows: decodeHistory(this.pii, id, e.section, e.payload),
    }));
    if (entries.length)
      await this.db.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorAccountId: user.account!.id,
          actorId: user.account!.employeeId,
          action: "employee.imported_history.view",
          entityType: "Employee",
          entityId: id,
          afterValue: { sections },
        },
      });
    return result;
  }
}
