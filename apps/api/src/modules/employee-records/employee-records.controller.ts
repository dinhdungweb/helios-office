import { Body, Controller, Delete, Get, Param, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import {
  BankAccountsDto,
  ExperienceDto,
  IdentityDocumentDto,
  QualificationDto,
  RelativeDto,
  TaxInsuranceDto,
  UpdateExperienceDto,
  UpdateIdentityDocumentDto,
  UpdateQualificationDto,
  UpdateRelativeDto
} from "./employee-records.dto";
import { EmployeeRecordsService } from "./employee-records.service";

// Phase 4 task 3 (HR-23 → HR-26, HR-37). Being the person, or holding the employee / sensitive-data
// permissions with the person in scope, is checked in the service (like the request routes).
@ApiTags("employees")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller("employees/:id")
export class EmployeeRecordsController {
  constructor(private readonly records: EmployeeRecordsService) {}

  @Get("records")
  @ApiOkResponse({ description: "Identity, tax / insurance numbers, bank accounts, relatives, education and experience, with what the viewer may do." })
  all(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.records.records(user, id);
  }

  // HR-37
  @Get("identity")
  @ApiOkResponse({ description: "Identity documents, tax code, social insurance number (masked without permission)." })
  identity(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.records.identity(user, id);
  }

  @Post("identity-documents")
  addIdentityDocument(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: IdentityDocumentDto) {
    return this.records.addIdentityDocument(user, id, dto);
  }

  @Patch("identity-documents/:documentId")
  updateIdentityDocument(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("documentId") documentId: string, @Body() dto: UpdateIdentityDocumentDto) {
    return this.records.updateIdentityDocument(user, id, documentId, dto);
  }

  @Delete("identity-documents/:documentId")
  deleteIdentityDocument(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("documentId") documentId: string) {
    return this.records.deleteIdentityDocument(user, id, documentId);
  }

  @Put("tax-insurance")
  @ApiOkResponse({ description: "Set or clear (null) the tax code and social insurance number." })
  setTaxInsurance(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: TaxInsuranceDto) {
    return this.records.setTaxInsurance(user, id, dto);
  }

  // HR-26
  @Get("bank-accounts")
  bankAccounts(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.records.bankAccounts(user, id);
  }

  @Put("bank-accounts")
  @ApiOkResponse({ description: "Replace the bank accounts; one is primary (salary)." })
  replaceBankAccounts(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: BankAccountsDto) {
    return this.records.replaceBankAccounts(user, id, dto);
  }

  // HR-23
  @Get("dependents")
  @ApiOkResponse({ description: "Relatives, dependents first." })
  relatives(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.records.relatives(user, id);
  }

  @Post("dependents")
  addRelative(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: RelativeDto) {
    return this.records.addRelative(user, id, dto);
  }

  @Patch("dependents/:dependentId")
  updateRelative(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("dependentId") relativeId: string, @Body() dto: UpdateRelativeDto) {
    return this.records.updateRelative(user, id, relativeId, dto);
  }

  @Delete("dependents/:dependentId")
  deleteRelative(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("dependentId") relativeId: string) {
    return this.records.deleteRelative(user, id, relativeId);
  }

  // HR-24
  @Get("qualifications")
  qualifications(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.records.qualifications(user, id);
  }

  @Post("qualifications")
  addQualification(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: QualificationDto) {
    return this.records.addQualification(user, id, dto);
  }

  @Patch("qualifications/:qualificationId")
  updateQualification(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("qualificationId") qualificationId: string, @Body() dto: UpdateQualificationDto) {
    return this.records.updateQualification(user, id, qualificationId, dto);
  }

  @Delete("qualifications/:qualificationId")
  deleteQualification(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("qualificationId") qualificationId: string) {
    return this.records.deleteQualification(user, id, qualificationId);
  }

  // HR-25
  @Get("experiences")
  experiences(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.records.experiences(user, id);
  }

  @Post("experiences")
  addExperience(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: ExperienceDto) {
    return this.records.addExperience(user, id, dto);
  }

  @Patch("experiences/:experienceId")
  updateExperience(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("experienceId") experienceId: string, @Body() dto: UpdateExperienceDto) {
    return this.records.updateExperience(user, id, experienceId, dto);
  }

  @Delete("experiences/:experienceId")
  deleteExperience(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("experienceId") experienceId: string) {
    return this.records.deleteExperience(user, id, experienceId);
  }
}
