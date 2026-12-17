import { attendanceListColumns } from "../../common/import-export/spreadsheet";
import {deviceExportFields,deviceEmployeeLabels} from "./device-export";
import { BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import { deviceSyncState, deviceFilterFacts, parseDeviceFilter, matchesDeviceFilter } from "./device-filter";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { ExportHandler, ImportHandler, RowValidation, SheetColumn, SheetRow, TransferContext } from "../../common/import-export/import-export.types";
import { dateCell, textCell } from "../../common/import-export/spreadsheet";
import { DEVICE_TYPE_LABELS, DEVICE_TYPES, normalizeDeviceSettings } from "./device-settings";
import type { CreateAttendanceDeviceDto } from "./attendance-devices.dto";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CreateAttendanceDeviceDto as DeviceDto } from "./attendance-devices.dto";

const folded = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").toLowerCase().trim();
type Params = { fields?:string[]; filter?: string; ids?: string[]; kind?: string; q?: string; status?: string };
type Row = CreateAttendanceDeviceDto;
const ALLOWED = { both: "Checkin/Checkout", in: "Chỉ checkin", out: "Chỉ checkout" };

@Injectable()
export class DeviceTransferHandler implements ImportHandler<Row>, ExportHandler<Params>, OnModuleInit {
  readonly type = "attendance-devices";
  readonly title = "Máy chấm công";
  readonly permissionKeys = ["attendance.device.manage"];
  readonly columns: SheetColumn[] = [
    { key: "deviceId", header: "Mã máy", required: true, example: "QA-MCC-01", width: 20 },
    { key: "deviceName", header: "Tên máy", example: "Máy văn phòng", width: 28 },
    { key: "machineType", header: "Loại máy", example: "ZK Device", width: 24 },
    { key: "status", header: "Trạng thái", example: "Tạm dừng", width: 18 },
    { key: "locationName", header: "Tên địa điểm", width: 28 },
    { key: "storeCode", header: "Mã địa điểm", width: 18 },
    { key: "ipAddress", header: "IP/Domain máy chấm công", width: 30 },
    { key: "syncFromDate", header: "Tải từ ngày", example: "2026-12-05", width: 18 },
    { key: "allowedPunches", header: "Cho phép", example: "Checkin/Checkout", width: 24 },
    { key: "note", header: "Ghi chú", width: 36 }
  ];
  constructor(private readonly prisma: PrismaService, private readonly registry: ImportExportRegistry) {}
  onModuleInit() { this.registry.registerImport(this); this.registry.registerExport(this); }
  async validate(rows: SheetRow[]): Promise<RowValidation<Row>[]> {
    const ids=rows.map(({values})=>String(values.deviceId??"").trim()).filter(Boolean);
    const existing=new Set((await this.prisma.attendanceDevice.findMany({
      where:{deviceId:{in:ids}},select:{deviceId:true}
    })).map(device=>device.deviceId));
    const seen = new Set<string>();
    return Promise.all(rows.map(async ({ row, values }) => {
      const data: Record<string, unknown> = {};
      for (const column of this.columns) {
        const value = values[column.key] ?? null;
        data[column.key] = value instanceof Date ? value.toISOString().slice(0, 10) : textCell(value);
      }
      if (!data.syncFromDate) data.syncFromDate = null;
      else { const date = dateCell(data.syncFromDate as string); if (date instanceof Date) data.syncFromDate = date.toISOString().slice(0, 10); }
      const type = String(data.machineType ?? "");
      data.machineType = Object.keys(DEVICE_TYPE_LABELS).find(key => folded(key) === folded(type) || folded(DEVICE_TYPE_LABELS[key]) === folded(type)) ?? (type || null);
      const status = folded(String(data.status ?? ""));
      data.status = ["hoat dong", "active"].includes(status) ? "active" : ["tam dung", "inactive", ""].includes(status) ? "inactive" : status;
      const mode = folded(String(data.allowedPunches ?? ""));
      data.allowedPunches = Object.keys(ALLOWED).find(key => folded(key) === mode || folded(ALLOWED[key as keyof typeof ALLOWED]) === mode) ?? (mode || "both");
      const dto = plainToInstance(DeviceDto, data);
      const issues = (await validate(dto)).flatMap(issue => Object.values(issue.constraints ?? {}).map(message => ({ column: issue.property, message })));
      const code = String(data.deviceId ?? "").trim();
      if(existing.has(code)) issues.push({column:"deviceId",message:"Máy chấm công đã tồn tại, vui lòng kiểm tra lại cho phép, mã địa điểm hoặc mã máy"});
      else if (seen.has(code)) issues.push({ column: "deviceId", message: "Mã máy trùng trong tệp." });
      seen.add(code);
      try {
        normalizeDeviceSettings(dto);
      } catch (e) {
        const column = dto.machineType && !DEVICE_TYPES.some(type => type === dto.machineType)
          ? "machineType"
          : dto.allowedPunches !== undefined && !Object.hasOwn(ALLOWED, dto.allowedPunches)
            ? "allowedPunches" : "syncFromDate";
        issues.push({ column, message: e instanceof Error ? e.message : "Cấu hình máy không hợp lệ." });
      }
      return issues.length ? { row, errors: issues } : { row, data: dto };
    }));
  }
  async commit(rows: Array<{ row: number; data: Row }>, context: TransferContext) {
    // Revalidate at commit too: preview is not a permission or validation bypass.
    const checks = await this.validate(rows.map(({ row, data }) => ({ row, values: Object.fromEntries(this.columns.map(c => [c.key, (data as unknown as Record<string, string | null>)[c.key] ?? null])) })));
    if (checks.some(row => row.errors?.length)) throw new BadRequestException("Tệp không còn hợp lệ. Kiểm tra lại dữ liệu.");
    const creator = await this.prisma.userAccount.findUnique({ where: { id: context.accountId }, select: { displayName: true } });
    return this.prisma.$transaction(async tx => {
      let created = 0;
      for (const { data } of rows) {
        const id = data.deviceId.trim();
        // Use the unique key to reject concurrent inserts instead of replacing a machine.
        const settings = { ...normalizeDeviceSettings(data), status: data.status ?? "inactive" };
        const saved = await tx.attendanceDevice.create({data:{deviceId:id,...settings,createdById:context.accountId,createdByName:creator?.displayName??null}});
        const snapshot = (value: unknown) => JSON.parse(JSON.stringify(value, (key, v) => key === "connectorConfigEncrypted" ? v ? "[configured]" : null : v));
        await tx.auditLog.create({ data: { actorAccountId: context.accountId, action: "attendance_device.create", entityType: "AttendanceDevice", entityId: saved.id, beforeValue: Prisma.DbNull, afterValue: snapshot({ ...saved, source: "import" }) } });
        created++;
      }
      return { created, updated:0 };
    }, { timeout: 60_000 });
  }
  parseParams(input: unknown): Params {
    const p = { ...((input ?? {}) as Params) };
    if (typeof p.ids === "string") { try { p.ids = JSON.parse(p.ids); } catch { throw new BadRequestException("Danh sách máy không hợp lệ."); } }
    if ((p.ids !== undefined && (!Array.isArray(p.ids) || p.ids.length > 500 || p.ids.some(id => typeof id !== "string"))) || (p.kind && !["all", "hanet", "other"].includes(p.kind)) || (p.status && !["active", "inactive"].includes(p.status)) || (p.q !== undefined && (typeof p.q !== "string" || p.q.length > 200))) throw new BadRequestException("Bộ lọc máy không hợp lệ.");
    if (p.filter !== undefined) { if (typeof p.filter !== "string") throw new BadRequestException("Bộ lọc không hợp lệ."); parseDeviceFilter(p.filter); }
    return { fields:deviceExportFields(p.fields).map(c=>c.key), filter: p.filter, ids: p.ids, kind: p.kind, q: p.q, status: p.status };
  }
  async sheets(params:Params,context:TransferContext){
    const columns=deviceExportFields(params.fields);
    const rows=await this.rows(params,context);
    return [{
      title: "Sheet1", layout: "attendance-list" as const, columns: attendanceListColumns(columns, rows),
      rows: rows.map(row => Object.fromEntries(columns.map(c => [c.key, row[c.key] ?? null]))),
    }];
  }
  async rows(params: Params,context?:TransferContext):Promise<Record<string,string|number|null>[]> {
    const devices = await this.prisma.attendanceDevice.findMany({ where: {
      ...(params.ids ? { id: { in: params.ids } } : {}),
      ...(params.status ? { status: params.status } : {}),
      AND: [params.kind === "hanet" ? { machineType: "hanet" } : params.kind === "other" ? { OR: [{ machineType: null }, { machineType: { not: "hanet" } }] } : {},
        params.q ? { OR: ["deviceId", "deviceName", "locationName", "storeCode", "ipAddress"].map(key => ({ [key]: { contains: params.q, mode: "insensitive" } })) } : {}]
    }, include: {workplace:{select:{name:true}}}, orderBy: { createdAt: "desc" } });
    // The table sends IDs in display order. SQL IN does not preserve that order.
    if (params.ids?.length) {
      const order = new Map(params.ids.map((id, index) => [id, index]));
      devices.sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity));
    }
    const filter = parseDeviceFilter(params.filter);
    const facts = await deviceFilterFacts(this.prisma, devices.map(d => d.deviceId), context?.scope);
    const exportNames = !params.fields || params.fields.includes("employees");
    const filterNames = filter.some(group => group.some(c => c.field === "employeeNames"));
    const names = context && (exportNames || filterNames)
      ? await deviceEmployeeLabels(this.prisma, context.scope, facts)
      : new Map<string, string>();
    const date=(v:Date|null,time=false)=>v?new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Ho_Chi_Minh",dateStyle:"short",...(time?{timeStyle:"short"}:{})}).format(v):null;
    return devices.filter(d => matchesDeviceFilter({ ...d, employeeNames: names.get(d.deviceId) ?? "", logCount: facts.get(d.deviceId)?.logs ?? 0, employeeCount: facts.get(d.deviceId)?.people ?? 0 }, filter, facts.get(d.deviceId)?.employees ?? [])).map(d => ({
      creator:d.createdByName,created:date(d.createdAt),from:date(d.syncFromDate),code:d.deviceId,
      name:DEVICE_TYPE_LABELS[d.machineType??""]||d.deviceName||d.deviceId,place:d.locationName || d.workplace?.name || null,
      location:[d.storeCode,d.locationName || d.workplace?.name].filter(Boolean).join(" - ") || null,address:d.ipAddress,connection:deviceSyncState(d.lastSyncAt) === "synced" ? "Đã đồng bộ" : "Đang đồng bộ",allow:ALLOWED[d.allowedPunches as keyof typeof ALLOWED]??ALLOWED.both,
      logs:facts.get(d.deviceId)?.logs??0,people:facts.get(d.deviceId)?.people??0,
      employees:exportNames ? names.get(d.deviceId) ?? null : null,sync:date(d.lastSyncAt,true),
      machineType: DEVICE_TYPE_LABELS[d.machineType ?? ""] ?? "", status: d.status === "active" ? "Hoạt động" : "Tạm dừng",  }));
  }
  fileName() { return "may-cham-cong.xlsx"; }
}
