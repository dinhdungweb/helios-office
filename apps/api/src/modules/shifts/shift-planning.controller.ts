import { Controller, DefaultValuePipe, Get, ParseIntPipe, Query, UseGuards } from "@nestjs/common";
import { Transform } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { ATTENDANCE_READ_PERMISSIONS, ATTENDANCE_SETUP_PERMISSION } from "./shifts.controller";
import { ShiftPlanningService } from "./shift-planning.service";

const toNumber = ({ value }: { value: unknown }) => typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;

class PlanningQuery {
  @IsOptional() @IsString() @MaxLength(160) q?: string;
  @IsOptional() @IsString() @MaxLength(24000) filter?: string;
  @IsOptional() @IsIn(["all"]) export?: "all";
  @IsOptional() @Transform(toNumber) @IsInt() @Min(1) @Max(1000000) page?: number;
  @IsOptional() @IsIn(["asc", "desc"]) direction?: "asc" | "desc";
}

class PlanListQuery extends PlanningQuery {
  @IsOptional() @IsIn(["groups", "individual", "mobile"]) kind?: "groups" | "individual" | "mobile";
  @IsOptional() @IsIn(["pending"]) status?: "pending";
  @IsOptional() @IsIn(["title", "kind", "category", "from", "to", "active", "createdAt", "mode"]) sort?: "title" | "kind" | "category" | "from" | "to" | "active" | "createdAt" | "mode";
}

class RegistrationListQuery extends PlanningQuery {
  @Matches(/^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])$/) month!: string;
  @IsOptional() @IsIn(["pending", "approved", "returned", "rejected", "cancelled"]) status?: "pending" | "approved" | "returned" | "rejected" | "cancelled";
  @IsOptional() @IsIn(["employee", "department", "position"]) sort?: "employee" | "department" | "position";
}

@Controller("shift-planning")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class ShiftPlanningController {
  constructor(private readonly planning: ShiftPlanningService) {}

  @Get("plans")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  plans(@CurrentUser() user: AuthenticatedUser, @Query() query: PlanListQuery) {
    return this.planning.plans(user, query);
  }

  @Get("templates")
  @RequireAnyPermission(...ATTENDANCE_READ_PERMISSIONS)
  templates(@CurrentUser() user: AuthenticatedUser) {
    return this.planning.templates(user);
  }

  @Get("export-history")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  exportHistory(@CurrentUser() user: AuthenticatedUser, @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number, @Query() query: Record<string, unknown>) {
    return this.planning.exportHistory(user, page, query);
  }

  @Get("registrations")
  @RequireAnyPermission(...ATTENDANCE_READ_PERMISSIONS)
  registrations(@CurrentUser() user: AuthenticatedUser, @Query() query: RegistrationListQuery) {
    return this.planning.registrations(user, query);
  }
}

export type { PlanningQuery, PlanListQuery, RegistrationListQuery };
