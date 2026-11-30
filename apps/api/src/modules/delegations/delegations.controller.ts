import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CandidateQueryDto, CreateDelegationDto, DelegationQueryDto, UpdateDelegationDto } from "./delegations.dto";
import { DelegationsService } from "./delegations.service";

// AU-21. One's own delegations need only signing in; another person's, or everyone's list, need
// permission.approvals.manage (checked in the service, like the request routes).
@ApiTags("approvals")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller("delegations")
export class DelegationsController {
  constructor(private readonly delegations: DelegationsService) {}

  @Get()
  @ApiOkResponse({ description: "Delegations I gave or received (scope=all: everyone's, for approval admins)." })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: DelegationQueryDto) {
    return this.delegations.list(user, query);
  }

  @Get("candidates")
  @ApiOkResponse({ description: "People who can receive a delegation: name, code, title and department of working employees (at most 20)." })
  candidates(@Query() query: CandidateQueryDto) {
    return this.delegations.candidates(query.q);
  }

  @Post()
  @ApiOkResponse({ description: "Delegate my approvals (or someone else's, for approval admins) for a period." })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateDelegationDto) {
    return this.delegations.create(user, dto);
  }

  @Patch(":id")
  @ApiOkResponse({ description: "Change the period, delegate or request types, or end the delegation today." })
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: UpdateDelegationDto) {
    return this.delegations.update(user, id, dto);
  }

  @Delete(":id")
  @ApiOkResponse({ description: "Cancel the delegation (kept for the record)." })
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.delegations.cancel(user, id);
  }
}
