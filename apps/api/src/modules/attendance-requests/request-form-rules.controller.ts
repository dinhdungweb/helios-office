import { Controller, Get, UseGuards } from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { readRequestRules } from "./request-rules";

// LV-38: which requests can be created and what their forms ask for. Not sensitive, so signing in is enough.
@Controller("attendance-requests/form-rules")
@UseGuards(JwtAuthGuard)
export class RequestFormRulesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  rules() {
    return readRequestRules(this.prisma);
  }
}
