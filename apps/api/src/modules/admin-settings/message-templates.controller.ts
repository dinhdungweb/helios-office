import { cleanTemplateEmail } from "./mail-template-html";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AuditService } from "../../common/audit/audit.service";
import { cleanWarningEmail } from "../../common/html/warning-email";
import { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { CurrentUser } from "../auth/current-user.decorator";
import { MailTemplateDto } from "./mail-settings.dto";
import { json, setting } from "./mail-accounts.service";

const prefix = "email-template:";
const valid = /^(?:[a-f0-9-]{36}|wage\.payslip\.(vi|en|zh|ja|ru))$/;
export function templateKey(id: string) {
  if (!valid.test(id)) throw new BadRequestException("Mã mẫu không hợp lệ.");
  return prefix + id;
}
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("system.accounts.manage")
@Controller("message-templates")
export class MessageTemplatesController {
  constructor(
    private db: PrismaService,
    private audit: AuditService,
  ) {}
  @Get()
  async list(@CurrentUser() user: AuthenticatedUser) {
    const rows = await this.db.adminSetting.findMany({
      where: { key: { startsWith: prefix } },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((r) => ({
      ...(r.payload as object),
      mine: (r.payload as { owner?: string })?.owner === user.account?.id,
      id: r.key.slice(prefix.length),
      createdAt: r.createdAt,
    }));
  }
  @Post()
  add(@Body() dto: MailTemplateDto, @CurrentUser() user: AuthenticatedUser) {
    return this.persist(randomUUID(), user, dto, true);
  }
  @Patch(":id")
  edit(@Param("id") id: string, @Body() dto: MailTemplateDto, @CurrentUser() user: AuthenticatedUser) {
    return this.persist(id, user, dto);
  }
  @Delete(":id")
  remove(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.persist(id, user);
  }
  private async persist(id: string, user: AuthenticatedUser, dto?: MailTemplateDto, create = false) {
    const key = templateKey(id);
    return this.db.$transaction(async (db) => {
      const old = await db.adminSetting.findUnique({ where: { key } });
      if (!old && (!dto || (!create && !id.startsWith("wage.payslip.")))) throw new NotFoundException();
      if (dto) {
        const html = id.startsWith("wage.") ? cleanWarningEmail(dto.html) : cleanTemplateEmail(dto.html);
        if (!dto.name.trim() || (!html.includes("<img ") && !html.replace(/<[^>]*>/g, "").trim()))
          throw new BadRequestException("Thiếu tên hoặc nội dung thư.");
        const data = {
          ...dto,
          html,
          heading: cleanWarningEmail(dto.heading || ""),
          footer: cleanWarningEmail(dto.footer || ""),
          owner: (old?.payload as { owner?: string } | null)?.owner || user.account?.id,
          by: (old?.payload as { by?: string } | null)?.by || user.account?.displayName,
        };
        await db.adminSetting.upsert({
          where: { key },
          create: setting(key, dto.name, data),
          update: { title: dto.name, payload: json(data) },
        });
      } else await db.adminSetting.delete({ where: { key } });
      await db.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          entityId: id,
          entityType: "MailTemplate",
          action: dto ? (old ? "mail_template.edit" : "mail_template.create") : "mail_template.delete",
        },
      });
      return { id };
    });
  }
}
