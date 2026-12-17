import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { IsDateString, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { requestTargetForOptions } from "../requests/request-creation-scope";
import { remainingOvertime } from "./overtime-limits";

class OvertimeAllowanceDto {
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsOptional() @IsString() @MaxLength(100) employeeId?: string;
}

@Controller("attendance-requests/overtime-allowance")
@UseGuards(JwtAuthGuard)
export class OvertimeAllowanceController {
  constructor(private readonly prisma: PrismaService, private readonly dataScope: DataScopeService) {}

  @Get()
  async allowance(@CurrentUser() user: AuthenticatedUser, @Query() query: OvertimeAllowanceDto) {
    const id = await requestTargetForOptions(this.prisma, this.dataScope, user, query.employeeId);
    return remainingOvertime(this.prisma, id, query.date);
  }
}
