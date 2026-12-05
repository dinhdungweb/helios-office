import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Put, UseGuards } from "@nestjs/common";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsString, Matches, MaxLength, ValidateNested } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { formFieldsKey, formRequestTypes, getRequestFormFields, requestFieldKinds, type RequestFormField } from "./request-form-fields";

class FieldDto implements RequestFormField {
  @Matches(/^[a-z][a-z0-9_-]{0,39}$/) key!: string;
  @IsString() @MaxLength(120) label!: string;
  @IsIn(requestFieldKinds) kind!: RequestFormField["kind"];
  @IsBoolean() required!: boolean;
  @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(120, { each: true }) options!: string[];
}

class FieldsDto {
  @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => FieldDto) fields!: FieldDto[];
}

function assertType(type: string) {
  if (!formRequestTypes.some((item) => item === type)) throw new BadRequestException("Loại đơn không có cấu hình form.");
}

@Controller("request-form-fields")
@UseGuards(JwtAuthGuard)
export class RequestFormFieldsController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get(":type")
  async fields(@CurrentUser() user: AuthenticatedUser, @Param("type") type: string) {
    assertType(type);
    return { fields: await getRequestFormFields(this.prisma, type), canManage: user.account?.adminRole === "system_admin" };
  }

  @Put(":type")
  async save(@CurrentUser() user: AuthenticatedUser, @Param("type") type: string, @Body() dto: FieldsDto) {
    if (user.account?.adminRole !== "system_admin") throw new ForbiddenException("Cần quyền quản trị hệ thống để cấu hình form.");
    assertType(type);
    const fields = dto.fields.map(({ key, label, kind, required, options }) => ({
      key, label: label.trim(), kind, required, options: kind === "choice" ? [...new Set(options.map((item) => item.trim()).filter(Boolean))] : []
    }));
    if (new Set(fields.map(({ key }) => key)).size !== fields.length || fields.some(({ label, kind, options }) => !label || (kind === "choice" && !options.length))) {
      throw new BadRequestException("Nhập tên trường, mã riêng cho từng trường và lựa chọn cho trường danh sách.");
    }
    const key = formFieldsKey(type);
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.adminSetting.findUnique({ where: { key }, select: { payload: true } });
      await tx.adminSetting.upsert({
        where: { key },
        create: { key, tier: "module", module: "requests", category: "requests", title: "Trường tùy biến đơn từ", summary: type, owner: "Quản trị hệ thống", status: "configured", controls: [], payload: fields },
        update: { payload: fields }
      });
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId ?? undefined, source: "manual", action: "request.form_fields.update",
        entityType: "AdminSetting", entityId: key, beforeValue: before?.payload ?? undefined, afterValue: fields
      } });
    });
    return fields;
  }
}
