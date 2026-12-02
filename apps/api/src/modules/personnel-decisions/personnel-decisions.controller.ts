import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CreatePersonnelDecisionDto, DecisionListQueryDto } from "./personnel-decisions.dto";
import { PersonnelDecisionsService } from "./personnel-decisions.service";

// HR-19: personnel decisions (transfer, appointment, dismissal, salary adjustment). Approving,
// returning, recalling go through the requests / approvals API like any request.
@ApiTags("personnel-decisions")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller("personnel-decisions")
export class PersonnelDecisionsController {
  constructor(private readonly decisions: PersonnelDecisionsService) {}

  @Get()
  @ApiOkResponse({ description: "Decisions concerning people in the caller's scope (or the caller)." })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: DecisionListQueryDto) {
    return this.decisions.list(user, query);
  }

  @Get(":id")
  @ApiOkResponse({ description: "One decision: old and new terms per employee, approval steps; salary when allowed." })
  detail(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.decisions.detail(user, id);
  }

  @Post()
  @ApiOkResponse({ description: "Create a decision and send it for approval." })
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreatePersonnelDecisionDto) {
    return this.decisions.create(user, body);
  }
}
