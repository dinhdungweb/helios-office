import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { IsString, Matches, MaxLength } from "class-validator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CertificateIssuersService } from "./certificate-issuers.service";

class CreateCertificateIssuerDto {
  @IsString()
  @Matches(/\S/u)
  @MaxLength(200)
  name!: string;
}

@Controller("employee-certificate-issuers")
@UseGuards(JwtAuthGuard)
export class CertificateIssuersController {
  constructor(private readonly issuers: CertificateIssuersService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.issuers.list(user);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateCertificateIssuerDto) {
    return this.issuers.create(user, dto.name);
  }
}

export { CreateCertificateIssuerDto };
