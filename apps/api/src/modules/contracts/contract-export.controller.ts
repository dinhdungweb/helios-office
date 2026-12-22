import { BadRequestException, Controller, DefaultValuePipe, Get, ParseIntPipe, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { ContractsService, CONTRACT_VIEW_KEYS } from "./contracts.service";
import { contractHistoryFilter, contractJobTitle } from "./contract-history-filter";
import { exportCatalog } from "./contract-export-fields";

@ApiTags("contracts")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireAnyPermission(...CONTRACT_VIEW_KEYS)
@Controller("contracts/export")
export class ContractExportController {
  constructor(private readonly prisma: PrismaService, private readonly contracts: ContractsService) {}

  @Get("fields")
  async fields(@CurrentUser() user: AuthenticatedUser) {
    return exportCatalog(await this.contracts.salaryExportComponents(user));
  }

  // Unlike the 7-day progress inbox, keep showing older jobs even after their files expire.
  @Get("history")
  async history(@CurrentUser() user: AuthenticatedUser, @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query() query: Record<string, unknown> = {}) {
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) throw new BadRequestException("Trang không hợp lệ.");
    const limit = 50;
    const owner = user.account?.id ?? "";
    const { where, term } = contractHistoryFilter(owner, query);
    const orderBy = [{ createdAt: "desc" }, { id: "desc" }] as const;
    // Trial searches the generated title (including local date and row count), not status labels.
    // Match only the caller's minimal metadata, then load at most one page of file details.
    const skip = (page - 1) * limit;
    const matches = term ? (await this.prisma.exportJob.findMany({
      where, orderBy: [...orderBy], select: { id: true, createdAt: true, rowCount: true }
    })).filter(job => contractJobTitle(job).toLowerCase().includes(term)) : null;
    const pageWhere = matches ? { ...where, id: { in: matches.slice(skip, skip + limit).map(j => j.id) } } : where;
    const [total, jobs] = await this.prisma.$transaction([
      this.prisma.exportJob.count({ where: matches ? pageWhere : where }),
      this.prisma.exportJob.findMany({
        where: pageWhere, skip: matches ? 0 : skip, take: limit, orderBy: [...orderBy],
        select: {
          id: true, status: true, rowCount: true, createdAt: true, finishedAt: true,
          createdBy: { select: { displayName: true } },
          file: { select: { status: true, purpose: true, ownerId: true, deletedAt: true } }
        }
      })
    ]);
    const items = jobs.map(({ file, ...job }) => ({
      ...job,
      available: job.status === "ready" && file?.status === "ready" && !file.deletedAt &&
        file.ownerId === owner && file.purpose === "export_file"
    }));
    return { page, total: matches?.length ?? total, limit, items };
  }
}
