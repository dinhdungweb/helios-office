import { PayrollCycleIdPipe } from "./payroll-cycle-id.pipe";
import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Header, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { PayrollCycleCalculationService, type PayrollOutputs } from "./payroll-cycle-calculation.service";
import { dayKey, pieceworkValue, usesPiecework, validWorkDate } from "./payroll-piecework";
import { matchesProductAudience } from "./payroll-product-audience";
import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";

const manage = "permission.payroll.manage";
const dayKinds = ["weekday", "weekend", "holiday"] as const;
const cycleSelect = { status: true, periodStart: true, periodEnd: true, calculationOutputs: true, pinnedTemplate: { select: { columns: true } } } as const;
const employeeSelect = { id: true, code: true, fullName: true, departmentId: true, positionId: true } as const;

type Rate = { typeId: string } & Record<typeof dayKinds[number], string>;
type ProductType = { id: string; name: string; active: boolean };

class PieceworkDto {
  @IsOptional() @IsUUID() entryId?: string;
  @IsString() @MaxLength(100) @Matches(/\S/) employeeId!: string;
  @IsUUID() productId!: string;
  @IsUUID() typeId!: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) workDate!: string;
  @IsIn(dayKinds) dayKind!: typeof dayKinds[number];
  @IsString() @Matches(/^\d{1,6}(?:\.\d{1,4})?$/) quantity!: string;
}

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-cycles/:id/piecework")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(manage)
@RequireTwoFactorStepUp("payroll")
export class PayrollPieceworkController {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService,
    private readonly audit: AuditService, private readonly calculations: PayrollCycleCalculationService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async list(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string) {
    const cycle = await this.cycle(this.prisma, id);
    const access = await this.employeeWhere(user, id);
    const [employees, entries, products, types, parents] = await Promise.all([
      this.prisma.employee.findMany({ where: access, select: employeeSelect, orderBy: { fullName: "asc" } }),
      this.prisma.payrollPiecework.findMany({ where: { cycleId: id, employee: access }, orderBy: [{ workDate: "desc" }, { id: "desc" }] }),
      this.prisma.payrollProduct.findMany({ where: { active: true, deletedAt: null }, orderBy: { name: "asc" } }),
      this.types(this.prisma), this.departmentParents(this.prisma)
    ]);
    if (!employees.length && (await this.scopes.resolve(user, [manage])).level !== "company") {
      throw new NotFoundException("Không có nhân sự trong phạm vi quản lý.");
    }
    return { editable: cycle.status === "draft", from: dayKey(cycle.periodStart), to: dayKey(cycle.periodEnd),
      employees: employees.map(({ id, code, fullName }) => ({ id, code, name: fullName })),
      products: products.flatMap(({ id, name, code, unit, rates, audience }) => {
        const employeeIds = employees.filter((employee) => matchesProductAudience(audience, employee, parents)).map((employee) => employee.id);
        const available = (rates as unknown as Rate[]).flatMap(({ typeId }) => types.filter((type) => type.id === typeId));
        return employeeIds.length && available.length ? [{ id, name, code, unit, employeeIds, types: available }] : [];
      }),
      entries: entries.map((entry) => ({ ...entry, workDate: dayKey(entry.workDate), value: pieceworkValue(entry.quantity, entry.unitPrice).toFixed() }))
    };
  }

  @Post()
  @SkipAudit()
  async save(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string, @Body() input: PieceworkDto) {
    const access = await this.employeeWhere(user, id);
    const quantity = new Prisma.Decimal(input.quantity);
    if (quantity.lte(0) || !validWorkDate(input.workDate)) throw new BadRequestException("Nhập ngày hợp lệ và sản lượng lớn hơn 0.");
    return this.prisma.$transaction(async (tx) => {
      const cycle = await this.lockDraft(tx, id);
      if (input.workDate < dayKey(cycle.periodStart) || input.workDate > dayKey(cycle.periodEnd)) {
        throw new BadRequestException("Ngày sản lượng phải nằm trong kỳ lương.");
      }
      const employee = await tx.employee.findFirst({ where: { AND: [{ id: input.employeeId }, access] }, select: employeeSelect });
      if (!employee) throw new NotFoundException("Không tìm thấy nhân sự của kỳ trong phạm vi quản lý.");
      const identity = { cycleId: id, employeeId: employee.id, productId: input.productId, typeId: input.typeId, workDate: new Date(input.workDate) };
      const where = { cycleId_employeeId_productId_typeId_workDate: identity };
      const existing = await tx.payrollPiecework.findUnique({ where });
      if (input.entryId && input.entryId !== existing?.id) {
        throw new ConflictException("Dòng sản lượng vừa thay đổi. Hãy tải lại bảng lương.");
      }
      if (existing && existing.dayKind === input.dayKind && existing.quantity.eq(quantity)) return { id: existing.id };
      if (existing && !input.entryId) {
        throw new ConflictException("Đã có sản lượng cùng nhân sự, ngày, sản phẩm và loại đơn giá. Mở dòng đó để sửa.");
      }

      let price: { unitPrice: Prisma.Decimal; typeName: string; productName: string };
      if (existing?.dayKind === input.dayKind) {
        price = { unitPrice: existing.unitPrice, typeName: existing.typeName, productName: existing.productName };
      } else {
        const [product, types, parents] = await Promise.all([
          tx.payrollProduct.findFirst({ where: { id: input.productId, deletedAt: null, active: true } }),
          this.types(tx), this.departmentParents(tx)
        ]);
        const type = types.find(({ id }) => id === input.typeId);
        const rate = (product?.rates as Rate[] | undefined)?.find(({ typeId }) => typeId === input.typeId);
        if (!product || !type || !rate || !matchesProductAudience(product.audience, employee, parents)) {
          throw new BadRequestException("Sản phẩm hoặc loại đơn giá không áp dụng cho nhân sự này.");
        }
        price = { unitPrice: new Prisma.Decimal(rate[input.dayKind]), typeName: type.name, productName: product.name };
      }
      const data = { ...price, dayKind: input.dayKind, quantity };
      const row = await tx.payrollPiecework.upsert({ where, create: { ...identity, ...data }, update: data, select: { id: true } });
      await this.refresh(tx, user, id, employee.id, cycle);
      await this.writeAudit(tx, user, row.id, existing ? "update" : "create", id, employee.id);
      return row;
    });
  }

  @Delete(":entryId")
  @SkipAudit()
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string, @Param("entryId", ParseUUIDPipe) entryId: string) {
    const access = await this.employeeWhere(user, id);
    return this.prisma.$transaction(async (tx) => {
      const cycle = await this.lockDraft(tx, id);
      const entry = await tx.payrollPiecework.findFirst({ where: { id: entryId, cycleId: id, employee: access }, select: { employeeId: true } });
      if (!entry) throw new NotFoundException("Không tìm thấy dòng sản lượng.");
      await tx.payrollPiecework.delete({ where: { id: entryId } });
      await this.refresh(tx, user, id, entry.employeeId, cycle);
      await this.writeAudit(tx, user, entryId, "delete", id, entry.employeeId);
      return { id: entryId };
    });
  }

  private async employeeWhere(user: AuthenticatedUser, cycleId: string): Promise<Prisma.EmployeeWhereInput> {
    return { AND: [this.scopes.employeeWhere(await this.scopes.resolve(user, [manage])),
      { OR: [{ payrollCycleMemberships: { some: { payrollCycleId: cycleId } } }, { payrollItems: { some: { payrollCycleId: cycleId } } }] }] };
  }

  private async cycle(tx: Prisma.TransactionClient, id: string) {
    const cycle = await tx.payrollCycle.findFirst({ where: { id, deletedAt: null }, select: cycleSelect });
    if (!cycle) throw new NotFoundException("Không tìm thấy kỳ lương.");
    const columns = (cycle.pinnedTemplate?.columns ?? []) as unknown as PayrollPreviewColumnDto[];
    if (!usesPiecework(columns)) throw new ConflictException("Loại bảng lương cần có cột nguồn Tổng tiền sản phẩm.");
    return { ...cycle, columns };
  }

  private async lockDraft(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT "id" FROM "PayrollCycle" WHERE "id" = ${id} FOR UPDATE`;
    const cycle = await this.cycle(tx, id);
    if (cycle.status !== "draft") throw new ConflictException("Chỉ sửa được sản lượng khi bảng lương chưa chốt.");
    return cycle;
  }

  private refresh(tx: Prisma.TransactionClient, user: AuthenticatedUser, id: string, employeeId: string, cycle: Awaited<ReturnType<PayrollPieceworkController["cycle"]>>) {
    return this.calculations.refreshPiecework(tx, user, id, employeeId, cycle.columns, cycle.calculationOutputs as PayrollOutputs | null, cycle);
  }

  private async types(tx: Prisma.TransactionClient) {
    const setting = await tx.adminSetting.findUnique({ where: { key: "payroll.product-types" }, select: { payload: true } });
    return ((setting?.payload ?? []) as unknown as ProductType[]).filter(({ active }) => active);
  }

  private async departmentParents(tx: Prisma.TransactionClient) {
    const departments = await tx.department.findMany({ select: { id: true, parentId: true } });
    return new Map(departments.map(({ id, parentId }) => [id, parentId]));
  }

  private writeAudit(tx: Prisma.TransactionClient, user: AuthenticatedUser, entryId: string, action: string, cycleId: string, employeeId: string) {
    return tx.auditLog.create({ data: { ...this.audit.contextFields(), entityType: "PayrollPiecework", entityId: entryId,
      actorId: user.account?.employeeId, actorAccountId: user.account?.id, action: `payroll_piecework.${action}`, afterValue: { cycleId, employeeId } } });
  }
}
