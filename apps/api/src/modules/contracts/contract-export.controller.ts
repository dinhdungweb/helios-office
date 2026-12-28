import { BadRequestException, Controller, DefaultValuePipe, Get, ParseIntPipe, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { ContractsService, CONTRACT_VIEW_KEYS } from "./contracts.service";
import { exportHistory } from "./contract-history-filter";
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
    return exportHistory(this.prisma, { owner, query, page, limit });
  }
}
