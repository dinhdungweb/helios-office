import { Controller, ForbiddenException, Get, Query, UseGuards } from "@nestjs/common";
import { IsDateString, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { resolveDay } from "./request-day";
import { findShiftColleague } from "./shift-exchange";

class ExchangeOptionsDto {
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsOptional() @IsString() @MaxLength(100) employeeId?: string;
}

@Controller("attendance-requests")
@UseGuards(JwtAuthGuard)
export class ShiftExchangeOptionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("swap-options")
  async options(@CurrentUser() user: AuthenticatedUser, @Query() query: ExchangeOptionsDto) {
    const me = user.account?.employeeId;
    if (!me) throw new ForbiddenException("Tài khoản chưa gắn hồ sơ nhân sự.");
    const requester = await this.prisma.employee.findUnique({ where: { id: me }, select: { departmentId: true } });
    if (!requester) throw new ForbiddenException("Không tìm thấy hồ sơ nhân sự.");
    const employeeId = query.employeeId ? (await findShiftColleague(this.prisma, me, query.employeeId)).id : me;
    const [people, day] = await Promise.all([
      this.prisma.employee.findMany({
        where: { id: { not: me }, departmentId: requester.departmentId, status: { in: ["active", "onboarding", "offboarding"] }, userAccount: { accountStatus: "active" } },
        select: { id: true, code: true, fullName: true },
        orderBy: [{ fullName: "asc" }, { code: "asc" }]
      }),
      resolveDay(this.prisma, employeeId, query.date)
    ]);
    const shift = day.shift;
    return { people, employed: day.employed, shift: shift ? {
      id: shift.id, code: shift.code, name: shift.name, startMinute: shift.startMinute, endMinute: shift.endMinute
    } : null };
  }
}
