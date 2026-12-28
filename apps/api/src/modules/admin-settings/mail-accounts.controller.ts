import { MailResendDto, ResendFilterDto } from "./mail-resend";
import { Body, Patch, Controller, Delete, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { CurrentUser } from "../auth/current-user.decorator";
import { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { MailAccountsService } from "./mail-accounts.service";
import { CallbackDto, ConnectDto, MailAccountDto, SendMailDto } from "./mail-settings.dto";

@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("system.accounts.manage")
@Controller("mail-accounts")
export class MailAccountsController {
  constructor(private mail: MailAccountsService) {}
  // Users granted use of specific senders only get public addresses, never SMTP settings.
  @Get()
  @RequirePermissions()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.mail.list(user);
  }
  @Post("send")
  @RequirePermissions()
  send(@Body() dto: SendMailDto, @CurrentUser() user: AuthenticatedUser) {
    return this.mail.send(dto, user);
  }
  @Get("resend")
  resendSettings(@Query() filter: ResendFilterDto) {
    return this.mail.resendSettings(filter);
  }
  @Patch("resend")
  updateResend(@Body() dto: MailResendDto, @CurrentUser() user: AuthenticatedUser) {
    return this.mail.configureResend(dto, user);
  }
  @Get("keywords")
  keywords() {
    return this.mail.keywords();
  }
  @Get("history")
  history(
    @Query("page") page: string,
    @Query("filter") filter: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query("view") view?: string,
  ) {
    return this.mail.history(Math.min(1000000, parseInt(page) || 1), filter, user, view);
  }
  @Post("history/:id/retry")
  retry(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.mail.retry(id, user);
  }
  @Post()
  save(@Body() dto: MailAccountDto, @CurrentUser() user: AuthenticatedUser) {
    return this.mail.save(dto, user);
  }
  @Post("verify")
  verify(@Body() dto: MailAccountDto, @CurrentUser() user: AuthenticatedUser) {
    return this.mail.verify(dto, user);
  }
  @Delete(":id")
  remove(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.mail.remove(id, user);
  }
  @Post("oauth")
  start(@Body() dto: ConnectDto, @CurrentUser() user: AuthenticatedUser) {
    return this.mail.start(dto.id, user);
  }
  @Post("callback")
  finish(@Body() dto: CallbackDto, @CurrentUser() user: AuthenticatedUser) {
    return this.mail.finish(dto, user);
  }
}
