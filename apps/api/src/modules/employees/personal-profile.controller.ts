import { BadRequestException, Body, Controller, Get, Header, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsUUID, Min } from "class-validator";
import { PrismaService } from "../../common/prisma/prisma.service";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { LeaveReportService } from "../leave/leave-report.service";
import { CompensationReports } from "../leave/compensation-reports";
import { localDate } from "../attendance/engine/zoned-time";
import { EmployeesService } from "./employees.service";
import { ownEmployeeId } from "./my-profile.service";
import { ProfileChangeHandler } from "./profile-change.handler";
import { ProfileAttendanceQuery, ProfileAttendanceService } from "./profile-attendance.service";
import { PersonalOverviewService } from "./personal-overview.service";

class MyAttachment {
  @IsUUID() fileId!: string;
}
class HistoryPage {
  @IsOptional() @IsIn(["pending"]) status?: "pending";
  @IsOptional() @IsInt() @Type(() => Number) @Min(1) page = 1;
}

@ApiTags("employees")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("employees/me")
export class PersonalProfileController {
  constructor(
    private readonly db: PrismaService,
    private readonly reports: LeaveReportService,
    private readonly compensation: CompensationReports,
    private readonly employees: EmployeesService,
    private readonly changes: ProfileChangeHandler,
    private readonly overview: PersonalOverviewService,
    private readonly attendance: ProfileAttendanceService,
  ) {}

  @Get("overview")
  @Header("Cache-Control", "private, no-store")
  summary(@CurrentUser() user: AuthenticatedUser) {
    return this.overview.load(user);
  }

  @Get("attendance-indicators")
  @Header("Cache-Control", "private, no-store")
  indicators(@CurrentUser() user: AuthenticatedUser, @Query() query: ProfileAttendanceQuery) {
    return this.attendance.read(user, query);
  }

  @Get("insurance")
  @Header("Cache-Control", "private, no-store")
  insurance(@CurrentUser() user: AuthenticatedUser) {
    const employeeId = ownEmployeeId(user);
    return this.db.insuranceMovement.findMany({
      where: { employeeId },
      orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }],
      select: { id: true, kind: true, effectiveDate: true },
    });
  }

  @Get("leave")
  @Header("Cache-Control", "private, no-store")
  async leave(@CurrentUser() user: AuthenticatedUser) {
    const { annual, months, history } = await this.reports.detail(user, ownEmployeeId(user));
    return { annual, months, history };
  }

  @Get("compensatory")
  @Header("Cache-Control", "private, no-store")
  async compensatory(@CurrentUser() user: AuthenticatedUser) {
    const employeeId = ownEmployeeId(user);
    const today = localDate(Date.now(), "Asia/Ho_Chi_Minh");
    const year = Number(today.slice(0, 4));
    const employee = await this.db.employee.findUniqueOrThrow({
      where: { id: employeeId },
      select: { startDate: true, endDate: true },
    });
    const from = localDate(employee.startDate.getTime(), "Asia/Ho_Chi_Minh").slice(0, 7);
    const to = employee.endDate
      ? localDate(employee.endDate.getTime(), "Asia/Ho_Chi_Minh").slice(0, 7)
      : today.slice(0, 7);
    // Use the same ledger, expiry plan and closed snapshots as the admin report.
    const reports = [];
    for (let y = year; y >= year - 3 && y >= Number(from.slice(0, 4)); y--) {
      const report = await this.compensation.list(user, { employeeId, year: y });
      if (!report.configured) break;
      reports.push(report);
    }
    return {
      annual: reports.flatMap(({ items, year }) =>
        items.map(({ total, actual, used, added, expired, advance }) => ({
          year,
          total,
          actual,
          used,
          added,
          expired,
          advance,
        })),
      ),
      months: reports.flatMap((r) =>
        r.months
          .filter((m) => {
            const period = r.year + "-" + String(m.month).padStart(2, "0");
            return period >= from && period <= to;
          })
          .map((m) => ({ ...m, year: r.year })),
      ),
      history: reports.flatMap((r) =>
        r.history
          .filter((h) => h.date.startsWith(r.year + "-"))
          .map(({ date, minutes, field, reasonCode, expires, note, imported }) => ({
            date,
            minutes,
            field,
            reasonCode,
            expires,
            note,
            imported,
          })),
      ),
    };
  }

  @Get("change-requests")
  @Header("Cache-Control", "private, no-store")
  async history(@CurrentUser() user: AuthenticatedUser, @Query() query: HistoryPage) {
    const requesterId = ownEmployeeId(user);
    const where = { requesterId, type: "profile_change", status: query.status };
    const pageSize = 20;
    const [count, rows] = await Promise.all([
      this.db.request.count({ where }),
      this.db.request.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: pageSize,
        skip: (query.page - 1) * pageSize,
        include: {
          requester: { select: { fullName: true } },
          steps: {
            orderBy: [{ round: "desc" }, { openedAt: "desc" }],
            include: {
              assignees: {
                select: { employee: { select: { fullName: true } }, status: true, actedAt: true },
              },
            },
          },
        },
      }),
    ]);
    const items = await Promise.all(
      rows.map(async (r) => {
        // Use the approval handler's authorized projection, never return the stored payload.
        const { payload } = await this.changes.present(r, user);
        const steps = r.steps.filter((s) => s.round === r.round);
        const step = steps.find((s) => s.status === "active") ?? steps[0];
        const assigned = step?.assignees.filter((a) => a.actedAt || a.status === "pending") ?? [];
        return {
          id: r.id,
          name: r.requester.fullName,
          status: r.status,
          createdAt: r.createdAt,
          decidedAt: r.decidedAt,
          step: step?.name,
          approvers: assigned.map((a) => a.employee.fullName),
          change: payload,
        };
      }),
    );
    return { items, count, pageSize };
  }

  @Post("attachments")
  async attach(@CurrentUser() user: AuthenticatedUser, @Body() body: MyAttachment) {
    const employeeId = ownEmployeeId(user);
    const file = await this.db.storedFile.findFirst({
      where: {
        id: body.fileId,
        uploadedById: user.account!.id,
        ownerId: employeeId,
        ownerType: "Employee",
        purpose: "employee_document",
        status: "ready",
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!file) throw new BadRequestException("Không tìm thấy tài liệu bạn vừa tải lên.");
    return this.employees.attachDocument(
      employeeId,
      { fileId: file.id, fieldName: "personalAttachment" },
      employeeId,
      { level: "self", employeeIds: [employeeId], departmentIds: [] },
    );
  }
}
