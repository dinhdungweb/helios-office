import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Header, NotFoundException, Param, ParseUUIDPipe, Patch, Post, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsObject, IsOptional, IsString, IsUUID, Matches, MaxLength, ValidateNested } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { FilesService } from "../../common/files/files.service";
import { normalizeHeader, writeSheet, XLSX_MIME_TYPE } from "../../common/import-export/spreadsheet";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { ProductAudienceDto } from "./payroll-product-audience";
import { identifyPayrollProduct, lockPayrollSettings, readPayrollSettings } from "./payroll-settings";
import { PAYROLL_IMPORT_MAX_BYTES, readPayrollWorkbookSheet, valueOf, workbookAmount } from "./payroll-workbook";

const management = "permission.payroll.manage";
const amount = /^\d{1,14}(?:\.\d{1,4})?$/;
const key = "payroll.product-types";
const codePattern = /^[A-Za-z0-9][A-Za-z0-9_]{0,39}$/;
const photoLimit = 4 * 1024 * 1024;
const columns = [{ key: "code", header: "Mã sản phẩm" }, { key: "name", header: "Tên sản phẩm" },
  { key: "unit", header: "Đơn vị" }, { key: "type", header: "Loại đơn giá" }, { key: "weekday", header: "Giá ngày thường" },
  { key: "weekend", header: "Giá ngày nghỉ tuần" }, { key: "holiday", header: "Giá ngày nghỉ lễ" },
  { key: "variant", header: "Chủng loại/phiên bản" }, { key: "status", header: "Trạng thái" }, { key: "description", header: "Mô tả" }] as const;

class RateDto {
  @IsUUID() typeId!: string;
  @IsString() @Matches(amount) weekday!: string;
  @IsString() @Matches(amount) weekend!: string;
  @IsString() @Matches(amount) holiday!: string;
}

class ProductDto {
  @IsOptional() @IsString() @Matches(codePattern) code?: string;
  @IsString() @Matches(/\S/) @MaxLength(160) name!: string;
  @IsString() @Matches(/\S/) @MaxLength(40) unit!: string;
  @IsOptional() @IsString() @MaxLength(120) variant?: string;
  @IsOptional() @IsString() @MaxLength(1500) description?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => ProductAudienceDto) audience?: ProductAudienceDto;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ArrayUnique((rate: RateDto) => rate?.typeId)
  @ValidateNested({ each: true }) @Type(() => RateDto) rates!: RateDto[];
}

class ProductIdsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1000) @ArrayUnique() @IsUUID(undefined, { each: true }) productIds!: string[];
}

class ProductStatusDto extends ProductIdsDto {
  @IsBoolean() active!: boolean;
}

class ExportProductsDto extends ProductIdsDto {
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(columns.length) @ArrayUnique() @IsIn(columns.map((column) => column.key), { each: true })
  fields?: typeof columns[number]["key"][];
}

const rateFields: string[] = ["type", "weekday", "weekend", "holiday"];

type ProductType = { id: string; name: string; active: boolean };

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-products")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(management)
@RequireTwoFactorStepUp("payroll")
export class PayrollProductsController {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService, private readonly audit: AuditService,
    private readonly files: FilesService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async list(@CurrentUser() user: AuthenticatedUser) {
    await this.requireCompanyScope(user);
    const [items, types, { productCode }, employees, departments, positions] = await Promise.all([
      this.prisma.payrollProduct.findMany({ where: { deletedAt: null }, orderBy: [{ createdAt: "desc" }, { id: "asc" }] }),
      this.types(this.prisma), readPayrollSettings(this.prisma),
      this.prisma.employee.findMany({ select: { id: true, code: true, fullName: true }, orderBy: { fullName: "asc" } }),
      this.prisma.department.findMany({ select: { id: true, code: true, name: true }, orderBy: { name: "asc" } }),
      this.prisma.jobPosition.findMany({ select: { id: true, code: true, name: true }, orderBy: { name: "asc" } })
    ]);
    const images = items.length ? await this.prisma.storedFile.findMany({
      where: { ownerType: "PayrollProduct", ownerId: { in: items.map(({ id }) => id) }, purpose: "payroll_product_photo", status: "ready" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], distinct: ["ownerId"], select: { id: true, ownerId: true }
    }) : [];
    const photo = new Map(images.map(({ ownerId, id }) => [ownerId, id]));
    return { items: items.map((item) => ({ ...item, photoId: photo.get(item.id) ?? null })), types, allowManualCode: productCode.allowManual,
      audienceOptions: { employeeIds: employees.map(({ id, code, fullName }) => ({ id, code, name: fullName })), departmentIds: departments, positionIds: positions } };
  }

  @Post(":id/image")
  @SkipAudit()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: photoLimit, files: 1, fields: 0 } }))
  async addImage(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @UploadedFile() file?: Express.Multer.File) {
    await this.requireCompanyScope(user);
    const bytes = file?.buffer;
    const detected = bytes?.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" ? "image/png"
      : bytes?.subarray(0, 3).toString("hex") === "ffd8ff" ? "image/jpeg"
        : bytes?.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP" ? "image/webp" : null;
    if (!file || detected !== file.mimetype) throw new BadRequestException("Ảnh phải là PNG, JPEG hoặc WebP hợp lệ, tối đa 4 MB.");
    const stored = await this.files.uploadDirect(user, "payroll_product_photo", id, file);
    await this.auditEvent(this.prisma, user, "image", id, { fileId: stored.id });
    return { id: stored.id };
  }

  @Post("export")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async export(@CurrentUser() user: AuthenticatedUser, @Body() { productIds, fields }: ExportProductsDto) {
    const { items: available, types } = await this.list(user);
    const items = available.filter(({ id }) => productIds.includes(id));
    if (items.length !== productIds.length) throw new NotFoundException("Có sản phẩm không còn trong danh sách.");
    const selected = fields ? fields.map((field) => columns.find((column) => column.key === field)!) : columns;
    // One line per price; a list without any price field needs only one line per product.
    const perRate = selected.some((column) => rateFields.includes(column.key));
    const labels = new Map(types.map(({ id, name }) => [id, name]));
    const rows = items.flatMap(({ rates, active, ...item }) => (perRate ? rates as unknown as RateDto[] : (rates as unknown as RateDto[]).slice(0, 1)).map(({ typeId, ...rate }) => ({
      code: item.code, name: item.name, unit: item.unit, variant: item.variant, description: item.description,
      status: active ? "Hoạt động" : "Không hoạt động", type: labels.get(typeId) ?? "", ...rate
    })));
    await this.auditEvent(this.prisma, user, "export", "list", { count: items.length, fields: selected.map((column) => column.key) });
    return new StreamableFile(await writeSheet("Sản phẩm khoán", selected, rows), { type: XLSX_MIME_TYPE, disposition: 'attachment; filename="san-pham-khoan.xlsx"' });
  }

  @Get("import/template")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async template(@CurrentUser() user: AuthenticatedUser) {
    await this.requireCompanyScope(user);
    return new StreamableFile(await writeSheet("Sản phẩm khoán", columns, []), { type: XLSX_MIME_TYPE, disposition: 'attachment; filename="mau-san-pham-khoan.xlsx"' });
  }

  @Post("import")
  @SkipAudit()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: PAYROLL_IMPORT_MAX_BYTES, files: 1, fields: 0 } }))
  async import(@CurrentUser() user: AuthenticatedUser, @UploadedFile() file?: Express.Multer.File) {
    await this.requireCompanyScope(user);
    if (!file?.originalname.toLowerCase().endsWith(".xlsx") || !file.buffer?.length) throw new BadRequestException("Chọn tệp Excel .xlsx tối đa 4 MB.");
    const sheet = await readPayrollWorkbookSheet(file.buffer);
    if (sheet.rowCount < 2 || sheet.rowCount > 201) throw new BadRequestException("Tệp cần có từ 1 đến 200 dòng sản phẩm.");
    const indexed = new Map<string, number>();
    sheet.getRow(1).eachCell((cell, column) => indexed.set(normalizeHeader(valueOf(cell.value)), column));
    const fields = new Map(columns.flatMap(({ key: field, header }) => {
      const column = indexed.get(normalizeHeader(header));
      return column ? [[field, column] as const] : [];
    }));
    if (["name", "unit", "type", "weekday", "weekend", "holiday"].some((field) => !fields.has(field as typeof columns[number]["key"]))) {
      throw new BadRequestException("Dùng tệp mẫu và giữ các cột tên, đơn vị, loại đơn giá và ba mức giá.");
    }
    const types = await this.types(this.prisma);
    const groups = new Map<string, ProductDto>();
    for (let row = 2; row <= sheet.rowCount; row++) {
      const line = sheet.getRow(row);
      const cell = (field: typeof columns[number]["key"]) => fields.has(field) ? line.getCell(fields.get(field)!).value : null;
      if (!columns.some(({ key: field }) => valueOf(cell(field)))) continue;
      const name = valueOf(cell("name"));
      const unit = valueOf(cell("unit"));
      const code = valueOf(cell("code")).toUpperCase() || undefined;
      const variant = valueOf(cell("variant")) || undefined;
      const description = valueOf(cell("description")) || undefined;
      const status = normalizeHeader(valueOf(cell("status")));
      const label = normalizeHeader(valueOf(cell("type")));
      const matching = types.filter(({ name: typeName, active }) => active && normalizeHeader(typeName) === label);
      const weekday = workbookAmount(cell("weekday"));
      const weekend = workbookAmount(cell("weekend"));
      const holiday = workbookAmount(cell("holiday"));
      if (!name || name.length > 160 || !unit || unit.length > 40 || (variant?.length ?? 0) > 120 || (description?.length ?? 0) > 1500 ||
        (code && !codePattern.test(code)) || !["", "hoat dong", "khong hoat dong", "ngung hoat dong"].includes(status) || matching.length !== 1 ||
        weekday === null || weekend === null || holiday === null || [weekday, weekend, holiday].some((value) => !amount.test(value))) {
        throw new BadRequestException(`Kiểm tra mã, tên, đơn vị, loại đơn giá và số tiền ở hàng ${row}.`);
      }
      const entry = { code, name, unit, variant, description, active: status === "" || status === "hoat dong" };
      const identity = code ?? JSON.stringify([name, unit, variant]);
      const previous = groups.get(identity);
      const rate = { typeId: matching[0].id, weekday, weekend, holiday };
      if (previous) {
        if (Object.entries(entry).some(([field, value]) => previous[field as keyof typeof entry] !== value) || previous.rates.length >= 30 || previous.rates.some(({ typeId }) => typeId === rate.typeId)) {
          throw new BadRequestException(`Thông tin sản phẩm hoặc loại đơn giá bị trùng ở hàng ${row}.`);
        }
        previous.rates.push(rate);
      } else groups.set(identity, { ...entry, rates: [rate] });
    }
    if (!groups.size) throw new BadRequestException("Tệp không có dữ liệu sản phẩm.");
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockPayrollSettings(tx);
        for (const input of groups.values()) await this.persist(tx, user, input, types);
        return { count: groups.size };
      }, { timeout: 30_000 });
    } catch (error) { this.rethrow(error); }
  }

  @Post()
  @SkipAudit()
  create(@CurrentUser() user: AuthenticatedUser, @Body() input: ProductDto) {
    return this.save(user, input);
  }

  @Patch(":id")
  @SkipAudit()
  update(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() input: ProductDto) {
    return this.save(user, input, id);
  }

  @Get(":id/history")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async history(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    await this.requireCompanyScope(user);
    const logs = await this.prisma.auditLog.findMany({ where: { entityType: "PayrollProduct", entityId: id }, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: { id: true, action: true, createdAt: true, afterValue: true, actorAccount: { select: { displayName: true } }, employee: { select: { fullName: true } } } });
    return logs.map((log) => {
      const active = (log.afterValue as { active?: boolean } | null)?.active;
      return { id: log.id, type: log.action.replace("payroll_product.", ""), createdAt: log.createdAt,
        actor: log.actorAccount?.displayName ?? log.employee?.fullName ?? null, active: active ?? null };
    });
  }

  @Post("status")
  @SkipAudit()
  async setStatus(@CurrentUser() user: AuthenticatedUser, @Body() { productIds, active }: ProductStatusDto) {
    return this.change(user, productIds, async (tx, rows) => {
      const changed = rows.filter((row) => row.active !== active);
      await tx.payrollProduct.updateMany({ where: { id: { in: changed.map(({ id }) => id) }, deletedAt: null }, data: { active } });
      for (const { id } of changed) await this.auditEvent(tx, user, "status", id, { active });
      return { count: changed.length };
    });
  }

  @Post("delete")
  @SkipAudit()
  async removeMany(@CurrentUser() user: AuthenticatedUser, @Body() { productIds }: ProductIdsDto) {
    return this.change(user, productIds, async (tx, rows) => {
      await tx.payrollProduct.updateMany({ where: { id: { in: productIds }, deletedAt: null }, data: { deletedAt: new Date(), active: false } });
      for (const { id } of rows) await this.auditEvent(tx, user, "delete", id, {});
      return { count: rows.length };
    });
  }

  private async change<T>(user: AuthenticatedUser, ids: string[], work: (tx: Prisma.TransactionClient, rows: { id: string; active: boolean }[]) => Promise<T>) {
    await this.requireCompanyScope(user);
    return this.prisma.$transaction(async (tx) => {
      await lockPayrollSettings(tx);
      const rows = await tx.payrollProduct.findMany({ where: { id: { in: ids }, deletedAt: null }, select: { id: true, active: true } });
      if (rows.length !== ids.length) throw new NotFoundException("Có sản phẩm không còn trong danh sách.");
      return work(tx, rows);
    });
  }

  @Delete(":id")
  @SkipAudit()
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    await this.requireCompanyScope(user);
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.payrollProduct.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date(), active: false } });
      if (!result.count) throw new NotFoundException("Không tìm thấy sản phẩm.");
      await this.auditEvent(tx, user, "delete", id, {});
      return { id };
    });
  }

  private async save(user: AuthenticatedUser, input: ProductDto, id?: string) {
    await this.requireCompanyScope(user);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockPayrollSettings(tx);
        const current = id ? await tx.payrollProduct.findFirst({ where: { id, deletedAt: null } }) : null;
        if (id && !current) throw new NotFoundException("Không tìm thấy sản phẩm.");
        return this.persist(tx, user, input, await this.types(tx), current);
      });
    } catch (error) { this.rethrow(error); }
  }

  private async persist(tx: Prisma.TransactionClient, user: AuthenticatedUser, input: ProductDto, types: ProductType[], current?: { id: string; code: string; active: boolean } | null) {
    if (input.rates.some(({ typeId }) => !types.some(({ id, active }) => id === typeId && active))) {
      throw new BadRequestException("Kiểm tra các loại đơn giá đang hoạt động.");
    }
    const audience = input.audience;
    if (audience) {
      const [employees, departments, positions] = await Promise.all([
        tx.employee.count({ where: { id: { in: audience.employeeIds } } }),
        tx.department.count({ where: { id: { in: audience.departmentIds } } }),
        tx.jobPosition.count({ where: { id: { in: audience.positionIds } } })
      ]);
      if (employees !== audience.employeeIds.length || departments !== audience.departmentIds.length || positions !== audience.positionIds.length) {
        throw new BadRequestException("Kiểm tra đối tượng áp dụng của sản phẩm.");
      }
    }
    const requested = input.code?.trim().toUpperCase();
    const code = current && (!requested || requested === current.code) ? current.code : await identifyPayrollProduct(tx, user, requested);
    const data = { code, name: input.name.trim(), unit: input.unit.trim(), variant: input.variant?.trim() || null,
      description: input.description?.trim() || null, active: input.active ?? current?.active ?? true,
      ...(audience && { audience: { employeeIds: audience.employeeIds, departmentIds: audience.departmentIds, positionIds: audience.positionIds } }),
      rates: input.rates.map(({ typeId, weekday, weekend, holiday }) => ({ typeId, weekday, weekend, holiday })) };
    const row = current
      ? await tx.payrollProduct.update({ where: { id: current.id, deletedAt: null }, data })
      : await tx.payrollProduct.create({ data: { ...data, createdBy: user.account?.displayName ?? "" } });
    await this.auditEvent(tx, user, current ? "update" : "create", row.id, { code: row.code, active: row.active });
    return row;
  }

  private rethrow(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ConflictException("Mã sản phẩm đã tồn tại.");
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") throw new NotFoundException("Không tìm thấy sản phẩm.");
    throw error;
  }

  private async requireCompanyScope(user: AuthenticatedUser) {
    if ((await this.scopes.resolve(user, [management])).level !== "company") throw new ForbiddenException("Cần quyền quản lý lương phạm vi công ty.");
  }

  private async types(tx: Pick<Prisma.TransactionClient, "adminSetting">) {
    const row = await tx.adminSetting.findUnique({ where: { key }, select: { payload: true } });
    return Array.isArray(row?.payload) ? row.payload as unknown as ProductType[] : [];
  }

  private auditEvent(tx: Pick<Prisma.TransactionClient, "auditLog">, user: AuthenticatedUser, action: string, id: string, afterValue: Prisma.InputJsonObject) {
    return tx.auditLog.create({ data: { ...this.audit.contextFields(), actorAccountId: user.account?.id, actorId: user.account?.employeeId,
      entityType: "PayrollProduct", entityId: id, action: `payroll_product.${action}`, afterValue } });
  }
}
