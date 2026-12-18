import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { WorkflowTemplatesService } from "./workflow-templates.service";
import { WorkflowSettingsDto, WorkflowTemplateListQueryDto, WorkflowTemplateStatusDto, WorkflowTemplateWriteDto, WorkflowVersionQueryDto } from "./workflows.dto";

// WF-01 / WF-02: work process templates (system administrators).
@ApiTags("workflows")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("workflow-templates")
export class WorkflowTemplatesController {
  constructor(private readonly templates: WorkflowTemplatesService) {}

  @Get("access") access(@CurrentUser() user: AuthenticatedUser) { return this.templates.access(user); }
  @Get("settings") settings(@CurrentUser() user: AuthenticatedUser) { return this.templates.getSettings(user); }
  @Put("settings") updateSettings(@CurrentUser() user: AuthenticatedUser, @Body() dto: WorkflowSettingsDto) { return this.templates.updateSettings(user, dto); }
  @Get() list(@CurrentUser() user: AuthenticatedUser, @Query() query: WorkflowTemplateListQueryDto) { return this.templates.list(user, query); }
  @Post() create(@CurrentUser() user: AuthenticatedUser, @Body() dto: WorkflowTemplateWriteDto) { return this.templates.create(user, dto); }
  @Get(":id") get(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.templates.get(user, id); }
  @Patch(":id") update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: WorkflowTemplateWriteDto) { return this.templates.update(user, id, dto); }
  @Post(":id/status") status(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: WorkflowTemplateStatusDto) { return this.templates.setStatus(user, id, dto); }
  @Delete(":id") remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Query() query: WorkflowVersionQueryDto) { return this.templates.remove(user, id, query.version); }
}
