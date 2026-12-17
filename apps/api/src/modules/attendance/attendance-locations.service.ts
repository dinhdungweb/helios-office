import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AttendanceLocationDto } from "./attendance-locations.dto";
import { codeKey, locationCode, locationKey } from "./attendance-location-code";
import { parseIpRange } from "./engine/location-check";

// Valid check-in places (DV-07), like 1Office's "Chấm công GPS/Wifi" settings. Each place is one
// kind: a GPS point with a radius, a wifi network, or office IP ranges.

const LOCATION_INCLUDE = { workplace: { select: { id: true, name: true } } } satisfies Prisma.AttendanceLocationInclude;
const MAC = /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i;

const withCode = <T extends { code: string | null; number: number }>(place: T) => ({ ...place, code: locationCode(place) });

function assertFree(code: string, taken: Map<string, string>) {
  const owner = taken.get(codeKey(code));
  if (owner !== undefined) throw new BadRequestException(`Mã địa điểm ${code} trùng với "${owner}".`);
}
function freeCode(taken: Map<string, string>) {
  let number = taken.size + 1;
  while (taken.has(codeKey(locationCode({ code: null, number })))) number++;
  return locationCode({ code: null, number });
}

@Injectable()
export class AttendanceLocationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async findAll() {
    const locations = await this.prisma.attendanceLocation.findMany({ include: LOCATION_INCLUDE, orderBy: [{ status: "asc" }, { name: "asc" }] });
    return locations.map(withCode);
  }

  async create(dto: AttendanceLocationDto, actorId?: string) {
    const data = await this.validate(dto);
    const location = await this.prisma.$transaction(async (tx) => {
      const taken = await this.takenKeys(tx);
      const code = dto.code?.trim() || freeCode(taken);
      assertFree(code, taken);
      return tx.attendanceLocation.create({ data: { ...data, code }, include: LOCATION_INCLUDE });
    });
    await this.writeAudit("attendance_location.create", location.id, null, location, actorId);
    return withCode(location);
  }

  async update(id: string, dto: AttendanceLocationDto, actorId?: string) {
    const before = await this.find(id);
    const data = await this.validate(dto);
    const location = await this.prisma.$transaction(async (tx) => {
      const code = dto.code?.trim();
      if (code && code !== locationCode(before)) {
        assertFree(code, await this.takenKeys(tx, id));
        if (codeKey(code) !== locationKey(before)) await this.assertUnused(tx, before, "đổi mã");
      }
      return tx.attendanceLocation.update({ where: { id }, data: { ...data, ...(code ? { code } : {}) }, include: LOCATION_INCLUDE });
    });
    await this.writeAudit("attendance_location.update", id, before, location, actorId);
    return withCode(location);
  }

  // Check-in logs keep only the place's id and name. Formulas address a place by its code, so a place
  // they count cannot be removed (AT-64).
  async remove(id: string, actorId?: string) {
    const before = await this.find(id);
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      await this.assertUnused(tx, before, "xoá");
      await tx.attendanceLocation.delete({ where: { id } });
    });
    await this.writeAudit("attendance_location.delete", id, before, null, actorId);
    return { id, deleted: true };
  }

  private lock(tx: Prisma.TransactionClient) {
    return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('attendance-location-code'))`;
  }

  // Column names already used by other places. The lock keeps two people from taking the same one.
  private async takenKeys(tx: Prisma.TransactionClient, except?: string) {
    await this.lock(tx);
    const places = await tx.attendanceLocation.findMany({ select: { id: true, name: true, code: true, number: true } });
    return new Map(places.filter((place) => place.id !== except).map((place) => [locationKey(place), place.name]));
  }

  private async assertUnused(tx: Prisma.TransactionClient, place: { code: string | null; number: number }, action: string) {
    const key = locationKey(place);
    const name = new RegExp(`(?<![A-Z0-9_])${key}(?![A-Z0-9_])`, "i");
    const templates = await tx.attendanceTemplate.findMany({ select: { name: true, formulaRows: true } });
    const using = templates.filter(({ formulaRows }) => Array.isArray(formulaRows)
      && !formulaRows.some((row) => (row as { scope?: string; key?: string }).scope === "DATES" && (row as { key?: string }).key === key)
      && formulaRows.some((row) => name.test(String((row as { expression?: unknown }).expression ?? ""))));
    if (using.length) throw new ConflictException(`Không thể ${action}: từ khóa ${key} đang được dùng trong mẫu bảng công ${using.slice(0, 3).map((item) => `"${item.name}"`).join(", ")}.`);
  }

  private async find(id: string) {
    const location = await this.prisma.attendanceLocation.findUnique({ where: { id } });
    if (!location) throw new NotFoundException("Không tìm thấy điểm chấm công.");
    return location;
  }

  // Keeps only the fields of the chosen kind, so a place never half-matches another kind.
  private async validate(dto: AttendanceLocationDto) {
    if (dto.workplaceId) {
      const workplace = await this.prisma.workplace.findUnique({ where: { id: dto.workplaceId }, select: { id: true } });
      if (!workplace) throw new BadRequestException("Nơi làm việc không tồn tại.");
    }
    const base = { name: dto.name.trim(), type: dto.type, workplaceId: dto.workplaceId || null, status: dto.status ?? "active", note: dto.note?.trim() || null };
    const empty = { latitude: null, longitude: null, radiusMeters: 100, ssid: null, bssid: null, ipRanges: [] as string[] };

    if (dto.type === "gps") {
      if (typeof dto.latitude !== "number" || typeof dto.longitude !== "number") throw new BadRequestException("Chọn vị trí trên bản đồ hoặc nhập vĩ độ, kinh độ.");
      return { ...base, ...empty, latitude: dto.latitude, longitude: dto.longitude, radiusMeters: dto.radiusMeters ?? 100 };
    }
    if (dto.type === "wifi") {
      const ssid = dto.ssid?.trim() || null;
      const bssid = dto.bssid?.trim().toLowerCase().replace(/-/g, ":") || null;
      if (!ssid && !bssid) throw new BadRequestException("Nhập tên wifi (SSID) hoặc địa chỉ MAC của bộ phát (BSSID).");
      if (bssid && !MAC.test(bssid)) throw new BadRequestException("BSSID phải có dạng aa:bb:cc:dd:ee:ff.");
      return { ...base, ...empty, ssid, bssid };
    }
    const ipRanges = [...new Set((dto.ipRanges ?? []).map((range) => range.trim()).filter(Boolean))];
    if (ipRanges.length === 0) throw new BadRequestException("Nhập ít nhất một địa chỉ IP hoặc dải IP.");
    const invalid = ipRanges.filter((range) => !parseIpRange(range));
    if (invalid.length) throw new BadRequestException(`Dải IP không hợp lệ: ${invalid.join(", ")}. Dùng dạng 113.160.12.5 hoặc 113.160.12.0/24.`);
    return { ...base, ...empty, ipRanges };
  }

  private async writeAudit(action: string, entityId: string, before: unknown, after: unknown, actorId?: string) {
    const json = (value: unknown) => (value === null ? undefined : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue));
    await this.prisma.auditLog.create({
      data: { ...this.audit.contextFields(), actorId, action, entityType: "AttendanceLocation", entityId, beforeValue: json(before), afterValue: json(after) }
    });
  }
}
