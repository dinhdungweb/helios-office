import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { WorkflowRunsService } from "./workflow-runs.service";
import { WorkflowOptionsQueryDto, WorkflowRunCreateDto, WorkflowRunFormDto, WorkflowRunListQueryDto, WorkflowTaskActionDto } from "./workflows.dto";

// WF-05 / WF-06: processes run from a template, visible to the people taking part in them.
@ApiTags("workflows")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("workflow-runs")
export class WorkflowRunsController {
  constructor(private readonly runs: WorkflowRunsService) {}

  @Get() list(@CurrentUser() user: AuthenticatedUser, @Query() query: WorkflowRunListQueryDto) { return this.runs.list(user, query); }
  @Get("options") options(@CurrentUser() user: AuthenticatedUser, @Query() query: WorkflowOptionsQueryDto) { return this.runs.options(user, query); }
  @Get("templates/:templateId") template(@CurrentUser() user: AuthenticatedUser, @Param("templateId") id: string) { return this.runs.template(user, id); }
  @Post() create(@CurrentUser() user: AuthenticatedUser, @Body() dto: WorkflowRunCreateDto) { return this.runs.create(user, dto); }
  @Get(":id") get(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.runs.get(user, id); }
  @Patch(":id/form") form(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: WorkflowRunFormDto) { return this.runs.updateForm(user, id, dto); }
  @Post(":id/tasks/:taskId/complete") complete(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("taskId") taskId: string, @Body() dto: WorkflowTaskActionDto) { return this.runs.complete(user, id, taskId, dto); }
  @Post(":id/tasks/:taskId/cancel") cancel(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("taskId") taskId: string, @Body() dto: WorkflowTaskActionDto) { return this.runs.cancel(user, id, taskId, dto); }
}
