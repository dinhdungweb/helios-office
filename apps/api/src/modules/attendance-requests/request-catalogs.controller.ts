import { BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { randomUUID } from "node:crypto";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { cleanTemplateNote } from "../attendance/attendance-template-note";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { normalizeEmployeeLabel } from "../employee-records/employee-labels.service";
import { employmentReasonHistoryWhere, REASON_HISTORY_ACTIONS, type ReasonHistoryQuery } from "../employees/employment-reason-history";
import { ATTENDANCE_SETUP_PERMISSION } from "../shifts/shifts.controller";
import { catalogKey, catalogKinds, catalogPeriods, catalogTargets, readCatalog, type CatalogItem, type CatalogKind, type CatalogPeriod } from "./request-catalogs";

class CatalogItemDto {
  @IsString() @MaxLength(300) name!: string;
  @IsBoolean() active!: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(999999) maximum?: number | null;
  @IsOptional() @IsIn(["day", "week", "month", "year"]) period?: CatalogPeriod;
  @IsOptional() @IsBoolean() fined?: boolean;
  @IsOptional() @IsBoolean() requiredPunches?: boolean;
  @IsOptional() @IsBoolean() skipUnassigned?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(10_000_000_000) amount?: number | null;
  @IsOptional() @IsString() @MaxLength(7) color?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @ArrayUnique() @IsString({ each: true }) departmentIds?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @ArrayUnique() @IsString({ each: true }) positionIds?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @ArrayUnique() @IsString({ each: true }) accountIds?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @ArrayUnique() @IsString({ each: true }) contractTypeIds?: string[];
  @IsOptional() @IsString() @MaxLength(20000) description?: string;
}
class CatalogCreateDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => CatalogItemDto) items!: CatalogItemDto[];
}
class CatalogUpdateDto extends CatalogItemDto { @IsInt() @Min(1) version!: number; }
class CatalogDeleteDto { @IsInt() @Min(1) version!: number; }
class CatalogHistoryDto {
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
  @IsOptional() @IsIn(REASON_HISTORY_ACTIONS) action?: ReasonHistoryQuery["action"];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page?: number;
}

// `noun` as in "Không tìm thấy …", and the form's own words for "Lịch sử hoạt động".
const targetLabels = { departmentIds: "Phòng ban áp dụng", positionIds: "Vị trí áp dụng", accountIds: "Người áp dụng", contractTypeIds: "Loại hợp đồng áp dụng", description: "Mô tả" };
const catalogs: Record<CatalogKind, { title: string; noun: string; labels: Partial<Record<keyof CatalogItem, string>> }> = {
  checkin: { title: "Lý do checkin/out", noun: "lý do checkin/out", labels: { name: "Lý do", active: "Trạng thái", maximum: "Tối đa", period: "Đơn vị", fined: "Phạt tiền", ...targetLabels } },
  trip: { title: "Lý do công tác", noun: "lý do công tác", labels: { name: "Lý do công tác", active: "Trạng thái", maximum: "Tối đa", period: "Đơn vị", requiredPunches: "Yêu cầu chốt", skipUnassigned: "Không tính công ngày không có phân ca", ...targetLabels } },
  transport: { title: "Phương tiện công tác", noun: "phương tiện công tác", labels: { name: "Phương tiện", active: "Trạng thái" } },
  fee: { title: "Công tác phí", noun: "công tác phí", labels: { name: "Tiêu đề", active: "Trạng thái", amount: "Phí công tác" } },
  label: { title: "Nhãn đơn từ", noun: "nhãn", labels: { name: "Tên nhãn", active: "Trạng thái", color: "Màu" } }
};
const prefix = "attendance.request_catalog.";
const maxItems = 500;

// The fields of this list only, with their defaults. Anything else sent is dropped.
export function catalogFields(kind: CatalogKind, dto: CatalogItemDto): Partial<CatalogItem> & { name: string; active: boolean } {
  const name = dto.name.trim();
  if (!name) throw new BadRequestException(`Hãy nhập ${catalogs[kind].noun}.`);
  if (kind === "label") return { ...normalizeEmployeeLabel(name, dto.color ?? ""), active: dto.active };
  if (kind === "transport") return { name, active: dto.active };
  if (kind === "fee") return { name, active: dto.active, amount: dto.amount ?? null };
  const period = (catalogPeriods[kind] as readonly CatalogPeriod[]).find((item) => item === dto.period);
  if (!period) throw new BadRequestException("Đơn vị không hợp lệ.");
  return {
    name, active: dto.active, maximum: dto.maximum ?? null, period,
    ...(kind === "checkin" ? { fined: dto.fined === true } : { requiredPunches: dto.requiredPunches === true, skipUnassigned: dto.skipUnassigned === true }),
    departmentIds: dto.departmentIds ?? [], positionIds: dto.positionIds ?? [], accountIds: dto.accountIds ?? [], contractTypeIds: dto.contractTypeIds ?? [],
    description: cleanTemplateNote(dto.description ?? "")
  };
}

@Controller("attendance-requests/catalogs")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
export class RequestCatalogsController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get("targets")
  async targets() {
    const [departments, positions, accounts, contractTypes] = await Promise.all([
      this.prisma.department.findMany({ where: { status: "active" }, select: { id: true, name: true, parentId: true }, orderBy: { name: "asc" } }),
      this.prisma.jobPosition.findMany({ where: { status: "active" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      this.prisma.userAccount.findMany({ where: { accountStatus: "active" }, select: { id: true, displayName: true }, orderBy: { displayName: "asc" } }),
      this.prisma.contractType.findMany({ where: { status: "active" }, select: { id: true, name: true }, orderBy: { name: "asc" } })
    ]);
    return { departments, positions, accounts: accounts.map(({ id, displayName }) => ({ id, name: displayName })), contractTypes };
  }

  @Get(":kind")
  async list(@Param("kind") value: string) {
    const kind = this.kind(value);
    const items = await readCatalog(this.prisma, kind);
    const ids = [...new Set(items.flatMap(({ createdById, updatedById }) => [createdById, updatedById]).filter((id) => id !== null))];
    const people = await this.prisma.userAccount.findMany({ where: { id: { in: ids } }, select: { id: true, displayName: true } });
    const names = new Map(people.map(({ id, displayName }) => [id, displayName]));
    return { items: items.map((item) => ({ ...item, creatorName: names.get(item.createdById ?? "") ?? null, updaterName: names.get(item.updatedById ?? "") ?? null })) };
  }

  @Get(":kind/:id/history")
  async history(@Param("kind") value: string, @Param("id") id: string, @Query() query: CatalogHistoryDto) {
    this.kind(value);
    const { createdAt } = employmentReasonHistoryWhere(id, query);
    const page = query.page ?? 1;
    const rows = await this.prisma.auditLog.findMany({
      where: { entityId: id, entityType: "RequestCatalog", createdAt, action: { in: (query.action ? [query.action] : REASON_HISTORY_ACTIONS).map((action) => prefix + action) } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * 50, take: 51,
      select: { id: true, action: true, createdAt: true, afterValue: true, actorAccount: { select: { displayName: true } }, employee: { select: { fullName: true } } }
    });
    return {
      entries: rows.slice(0, 50).map((row) => ({
        id: row.id, action: row.action.slice(prefix.length), createdAt: row.createdAt, actor: row.actorAccount?.displayName ?? row.employee?.fullName ?? null,
        changedFields: (row.afterValue as { changedFields?: string[] } | null)?.changedFields ?? []
      })),
      nextPage: rows.length > 50 ? page + 1 : null
    };
  }

  // Several at once: Phương tiện công tác and Công tác phí are entered as rows.
  @Post(":kind")
  create(@CurrentUser() user: AuthenticatedUser, @Param("kind") value: string, @Body() dto: CatalogCreateDto) {
    const kind = this.kind(value);
    return this.change(user, kind, async (tx, items, stamp) => {
      const added: CatalogItem[] = [];
      for (const row of dto.items) {
        const fields = catalogFields(kind, row);
        await this.assertTargets(tx, fields);
        added.push({ id: randomUUID(), version: 1, createdAt: stamp.at, createdById: stamp.by, updatedAt: null, updatedById: null, ...fields });
      }
      for (const item of added) await this.log(tx, user, kind, "create", null, item);
      return { next: [...added, ...items], result: added };
    });
  }

  @Patch(":kind/:id")
  update(@CurrentUser() user: AuthenticatedUser, @Param("kind") value: string, @Param("id") id: string, @Body() dto: CatalogUpdateDto) {
    const kind = this.kind(value);
    return this.change(user, kind, async (tx, items, stamp) => {
      const old = this.current(kind, items, id, dto.version);
      const fields = catalogFields(kind, dto);
      await this.assertTargets(tx, fields, old);
      const item = { ...old, ...fields, version: old.version + 1, updatedAt: stamp.at, updatedById: stamp.by };
      await this.log(tx, user, kind, "update", old, item);
      return { next: items.map((row) => row.id === id ? item : row), result: item };
    });
  }

  // Requests keep the name and rules they were made with.
  @Delete(":kind/:id")
  remove(@CurrentUser() user: AuthenticatedUser, @Param("kind") value: string, @Param("id") id: string, @Body() dto: CatalogDeleteDto) {
    const kind = this.kind(value);
    return this.change(user, kind, async (tx, items) => {
      const old = this.current(kind, items, id, dto.version);
      await this.log(tx, user, kind, "delete", old, null);
      return { next: items.filter((row) => row.id !== id), result: { id } };
    });
  }

  private kind(value: string): CatalogKind {
    const kind = catalogKinds.find((item) => item === value);
    if (!kind) throw new NotFoundException("Không tìm thấy danh mục.");
    return kind;
  }

  private current(kind: CatalogKind, items: CatalogItem[], id: string, version: number) {
    const item = items.find((row) => row.id === id);
    if (!item) throw new NotFoundException(`Không tìm thấy ${catalogs[kind].noun}.`);
    if (item.version !== version) throw new ConflictException("Danh mục đã thay đổi. Vui lòng tải lại.");
    return item;
  }

  private change<T>(user: AuthenticatedUser, kind: CatalogKind,
    edit: (tx: Prisma.TransactionClient, items: CatalogItem[], stamp: { at: string; by: string | null }) => Promise<{ next: CatalogItem[]; result: T }>) {
    const key = catalogKey(kind);
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
      const { next, result } = await edit(tx, await readCatalog(tx, kind), { at: new Date().toISOString(), by: user.account?.id ?? null });
      const names = next.map(({ name }) => name.toLocaleLowerCase("vi"));
      const repeated = next.find(({ name }, index) => names.indexOf(name.toLocaleLowerCase("vi")) !== index);
      if (repeated) throw new BadRequestException(`“${repeated.name}” đã tồn tại.`);
      if (next.length > maxItems) throw new BadRequestException(`Danh mục có tối đa ${maxItems} dòng.`);
      const payload = next as unknown as Prisma.InputJsonValue;
      await tx.adminSetting.upsert({
        where: { key },
        create: { key, tier: "module", module: "attendance", category: "attendance", title: catalogs[kind].title, summary: "Danh mục dùng trong đơn từ", owner: "Nhân sự", status: "configured", controls: [], payload },
        update: { payload }
      });
      return result;
    });
  }

  // Someone who has left may stay on a saved reason; only newly picked targets must be active.
  private async assertTargets(tx: Prisma.TransactionClient, fields: Partial<CatalogItem>, old?: CatalogItem) {
    const added = (key: (typeof catalogTargets)[number]) => (fields[key] ?? []).filter((id) => !old?.[key]?.includes(id));
    const [departmentIds, positionIds, accountIds, contractTypeIds] = catalogTargets.map(added);
    const counts = await Promise.all([
      departmentIds.length ? tx.department.count({ where: { id: { in: departmentIds }, status: "active" } }) : 0,
      positionIds.length ? tx.jobPosition.count({ where: { id: { in: positionIds }, status: "active" } }) : 0,
      accountIds.length ? tx.userAccount.count({ where: { id: { in: accountIds }, accountStatus: "active" } }) : 0,
      contractTypeIds.length ? tx.contractType.count({ where: { id: { in: contractTypeIds }, status: "active" } }) : 0
    ]);
    if ([departmentIds, positionIds, accountIds, contractTypeIds].some((ids, index) => ids.length !== counts[index])) {
      throw new BadRequestException("Đối tượng áp dụng không còn hoạt động.");
    }
  }

  private async log(tx: Prisma.TransactionClient, user: AuthenticatedUser, kind: CatalogKind, action: "create" | "update" | "delete", before: CatalogItem | null, after: CatalogItem | null) {
    const { labels } = catalogs[kind];
    const changedFields = after ? (Object.keys(labels) as (keyof CatalogItem)[]).filter((key) => JSON.stringify(before?.[key]) !== JSON.stringify(after[key])).map((key) => labels[key]!) : [];
    await tx.auditLog.create({ data: {
      ...this.audit.contextFields(), actorId: user.account?.employeeId ?? undefined, actorAccountId: user.account?.id, source: "manual",
      action: prefix + action, entityType: "RequestCatalog", entityId: (after ?? before)!.id,
      ...(before ? { beforeValue: before as unknown as Prisma.InputJsonValue } : {}),
      afterValue: { kind, ...after, changedFields } as unknown as Prisma.InputJsonValue
    } });
  }
}
