import { Body, Controller, Delete, Param, Patch, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { UpdateContractAppendixDto } from "./contracts.dto";
import { ContractsService } from "./contracts.service";

// CT-07: one appendix. Its salary is history and cannot be changed here.
@ApiTags("contracts")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller("contract-appendices")
export class ContractAppendicesController {
  constructor(private readonly contracts: ContractsService) {}

  @Patch(":id")
  @ApiOkResponse({ description: "Edit an appendix (not its salary)." })
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: UpdateContractAppendixDto) {
    return this.contracts.updateAppendix(user, id, body);
  }

  @Delete(":id")
  @ApiOkResponse({ description: "Delete an appendix that changed no salary." })
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.contracts.deleteAppendix(user, id);
  }
}
