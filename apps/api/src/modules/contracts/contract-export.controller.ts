import { BadRequestException, Controller, DefaultValuePipe, Get, ParseIntPipe, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { CONTRACT_VIEW_KEYS } from "./contracts.service";
import { contractExportFields } from "./contract-export-fields";

@ApiTags("contracts")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireAnyPermission(...CONTRACT_VIEW_KEYS)
@Controller("contracts/export")
export class ContractExportController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("fields")
  fields() {
    return contractExportFields;
  }

  // Unlike the 7-day progress inbox, keep showing older jobs even after their files expire.
  @Get("history")
  async history(@CurrentUser() user: AuthenticatedUser, @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number) {
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) throw new BadRequestException("Trang không hợp lệ.");
    const limit = 50;
    const where = { type: "contracts", createdById: user.account?.id ?? "" };
    const [total, jobs] = await this.prisma.$transaction([
      this.prisma.exportJob.count({ where }),
      this.prisma.exportJob.findMany({
        where, skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
        file.ownerId === where.createdById && file.purpose === "export_file"
    }));
    return { page, total, limit, items };
  }
}
