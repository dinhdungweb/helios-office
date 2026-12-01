import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { DirectoryQueryDto } from "./directory.dto";
import { DirectoryService } from "./directory.service";

@ApiTags("directory")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("directory")
export class DirectoryController {
  constructor(private readonly directory: DirectoryService) {}

  @Get()
  @ApiOkResponse({ description: "Work contact details of current employees, or compact approval picker results." })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: DirectoryQueryDto) {
    return this.directory.list(user, query);
  }
}
