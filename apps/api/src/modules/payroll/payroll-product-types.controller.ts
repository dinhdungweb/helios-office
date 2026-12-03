import { Body, ConflictException, Controller, ForbiddenException, Get, Header, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsString, Matches, MaxLength } from "class-validator";
import { randomUUID } from "node:crypto";
import { AuditService } from "../../common/audit/audit.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";

const key = "payroll.product-types";
const normalizeName = (name: string) => name.trim().normalize("NFC");
const compareName = (name: string) => normalizeName(name).toLocaleLowerCase("vi");

type PayrollProductType = { id: string; name: string; active: boolean; createdAt: string; createdBy: string };

class CreatePayrollProductTypesDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20)
  @IsString({ each: true }) @Matches(/\S/, { each: true }) @MaxLength(120, { each: true })
  names!: string[];
}

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-settings/product-types")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.payroll.manage")
@RequireTwoFactorStepUp("payroll")
export class PayrollProductTypesController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  list(@CurrentUser() user: AuthenticatedUser) {
    if (user.account?.adminRole !== "system_admin") throw new ForbiddenException();
    return this.read(this.prisma);
  }

  @Post()
  @SkipAudit()
  create(@CurrentUser() user: AuthenticatedUser, @Body() input: CreatePayrollProductTypesDto) {
    const account = user.account;
    if (account?.adminRole !== "system_admin") throw new ForbiddenException();
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))::text`;
      const existing = await this.read(tx);
      const names = new Set(existing.map(({ name }) => compareName(name)));
      const createdAt = new Date().toISOString();
      const added = input.names.map((value) => {
        const name = normalizeName(value);
        const comparable = compareName(name);
        if (names.has(comparable)) throw new ConflictException(`Loại đơn giá “${name}” đã tồn tại.`);
        names.add(comparable);
        return { id: randomUUID(), name, active: true, createdAt, createdBy: account.displayName };
      });
      const payload = [...added, ...existing];
      await tx.adminSetting.upsert({ where: { key }, update: { payload }, create: {
        key, tier: "module", module: "payroll", category: "Bảng lương", title: "Loại sản phẩm",
        summary: "Danh mục loại đơn giá sản phẩm.", status: "configured", owner: "HCNS", controls: [], payload
      } });
      await tx.auditLog.createMany({ data: added.map(({ id, name }) => ({
        ...this.audit.contextFields(), actorAccountId: account.id, actorId: account.employeeId,
        entityType: "PayrollProductType", entityId: id, action: "payroll_product_type.create", afterValue: { name, active: true }
      })) });
      return added;
    });
  }

  private async read(db: Pick<PrismaService, "adminSetting">): Promise<PayrollProductType[]> {
    const row = await db.adminSetting.findUnique({ where: { key }, select: { payload: true } });
    return Array.isArray(row?.payload) ? row.payload as unknown as PayrollProductType[] : [];
  }
}
