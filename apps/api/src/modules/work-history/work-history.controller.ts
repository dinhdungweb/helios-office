import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CreateWorkHistoryDto, WorkHistoryService } from "./work-history.service";

// HR-18: the employee's work history (the employee, and HR within their scope).
@ApiTags("employees")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller("employees/:id/work-history")
export class WorkHistoryController {
  constructor(private readonly history: WorkHistoryService) {}

  @Get()
  @ApiOkResponse({ description: "Work history, newest first." })
  list(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.history.list(user, id);
  }

  @Post()
  @ApiOkResponse({ description: "Add a manual line to the work history." })
  create(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: CreateWorkHistoryDto) {
    return this.history.create(user, id, body);
  }
}
