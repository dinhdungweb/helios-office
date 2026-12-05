import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { AttendanceRecalcService } from "./attendance-recalc.service";
import { normalizeDeviceSettings } from "./device-settings";
import { parseCalendarDate } from "../shifts/assignment-date";
import { addDays, zonedInstant } from "./engine/zoned-time";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { CreateAttendanceDeviceDto, UpdateAttendanceDeviceDto } from "./attendance-devices.dto";

// Attendance machines (AT-19), like 1Office's "Máy chấm": each pushes punches through
// POST /attendance/sync with its device id. Devices that have logs are turned off rather than
// deleted, so their history stays readable.

export const DEVICE_MANAGE_PERMISSION = "attendance.device.manage";

const DEVICE_INCLUDE = {
  workplace: { select: { id: true, name: true } },
  _count: { select: { rawLogs: true, syncErrors: true } }
} satisfies Prisma.AttendanceDeviceInclude;

type DeviceRow = Prisma.AttendanceDeviceGetPayload<{ include: typeof DEVICE_INCLUDE }>;

function toView(device: DeviceRow) {
  const { _count, ...rest } = device;
  return { ...rest, logCount: _count.rawLogs, errorCount: _count.syncErrors };
}

@Injectable()
export class AttendanceDevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scopes: DataScopeService,
    private readonly recalc: AttendanceRecalcService
  ) {}

  async findAll() {
    const devices = await this.prisma.attendanceDevice.findMany({ include: DEVICE_INCLUDE, orderBy: [{ status: "asc" }, { deviceId: "asc" }] });
    return this.views(devices);
  }

  async create(dto: CreateAttendanceDeviceDto, actorId?: string, creator?: { id: string; name: string }) {
    await this.assertWorkplace(dto.workplaceId);
    try {
      const device = await this.prisma.attendanceDevice.create({
        data: {
          deviceId: dto.deviceId.trim(),
          ...normalizeDeviceSettings(dto),
          createdById: creator?.id ?? null,
          createdByName: creator?.name.slice(0, 160) ?? null,
          status: dto.status ?? "active"
        },
        include: DEVICE_INCLUDE
      });
      await this.writeAudit("attendance_device.create", device.id, null, device, actorId);
      return toView(device);
    } catch (error) {
      throw this.uniqueId(error);
    }
  }

  async update(id: string, dto: UpdateAttendanceDeviceDto, actorId?: string) {
    const before = await this.find(id);
    if (dto.workplaceId) await this.assertWorkplace(dto.workplaceId);
    const device = await this.prisma.attendanceDevice.update({
      where: { id },
      data: {
        ...normalizeDeviceSettings(dto),
        ...(dto.status !== undefined ? { status: dto.status } : {})
      },
      include: DEVICE_INCLUDE
    });
    await this.writeAudit(dto.status && dto.status !== before.status ? `attendance_device.${dto.status === "active" ? "enable" : "disable"}` : "attendance_device.update", id, before, device, actorId);
    return toView(device);
  }

  async remove(id: string, actorId?: string) {
    const device = await this.find(id);
    if (device._count.rawLogs > 0 || device._count.syncErrors > 0) {
      throw new ConflictException("Máy đã có log chấm công, hãy tắt máy thay vì xoá để giữ lịch sử.");
    }
    await this.prisma.attendanceDevice.delete({ where: { id } });
    await this.writeAudit("attendance_device.delete", id, device, null, actorId);
    return { id, deleted: true };
  }

  async findOne(id: string) {
    return (await this.views([await this.find(id)]))[0];
  }

  private async views(devices: DeviceRow[]) {
    if (!devices.length) return [];
    const counts = await this.prisma.$queryRaw<Array<{ deviceId: string; people: bigint }>>(Prisma.sql`
      SELECT "deviceId", COUNT(DISTINCT "employeeId") AS people
      FROM "AttendanceRawLog" WHERE "deviceId" IN (${Prisma.join(devices.map(d => d.deviceId))}) GROUP BY "deviceId"
    `);
    const byId = new Map(counts.map(row => [row.deviceId, Number(row.people)]));
    return devices.map(device => ({ ...toView(device), employeeCount: byId.get(device.deviceId) ?? 0 }));
  }

  // Replay retained machine data into the existing calculation queue; does not send a LAN command.
  async reprocess(user: AuthenticatedUser, id: string, from: string, to: string) {
    parseCalendarDate(from); parseCalendarDate(to);
    if (to < from || Date.parse(to) - Date.parse(from) > 365 * 86400000) throw new BadRequestException("Khoảng ngày từ 1 đến 366 ngày.");
    const device = await this.find(id);
    const policy = await this.prisma.attendancePolicy.findUnique({ where: { id: "default" } });
    const zone = policy?.timezone ?? "Asia/Ho_Chi_Minh";
    const scope = await this.scopes.resolve(user, [DEVICE_MANAGE_PERMISSION]);
    const rows = await this.prisma.attendanceRawLog.groupBy({
      by: ["employeeId"],
      where: { deviceId: device.deviceId, punchTime: { gte: new Date(zonedInstant(from, 0, zone)), lt: new Date(zonedInstant(addDays(to, 1), 0, zone)) }, employee: this.scopes.employeeWhere(scope) },
      _count: { _all: true }
    });
    const employeeIds = rows.map(row => row.employeeId);
    const job = employeeIds.length ? await this.recalc.request({ from, to, employeeIds, reason: "manual", requestedById: user.account?.employeeId ?? undefined }) : null;
    const logs = rows.reduce((sum, row) => sum + row._count._all, 0);
    await this.writeAudit("attendance_device.reprocess", id, null, { from, to, logs, employees: employeeIds.length, jobId: job?.id ?? null }, user.account?.employeeId ?? undefined);
    return { job, logs, employees: employeeIds.length };
  }

  private async find(id: string) {
    const device = await this.prisma.attendanceDevice.findUnique({ where: { id }, include: DEVICE_INCLUDE });
    if (!device) throw new NotFoundException("Không tìm thấy máy chấm công.");
    return device;
  }

  private async assertWorkplace(workplaceId?: string | null) {
    if (!workplaceId) return;
    const workplace = await this.prisma.workplace.findUnique({ where: { id: workplaceId }, select: { id: true } });
    if (!workplace) throw new BadRequestException("Nơi làm việc không tồn tại.");
  }

  private uniqueId(error: unknown) {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" ? new ConflictException("Mã máy đã tồn tại.") : error;
  }

  private async writeAudit(action: string, entityId: string, before: unknown, after: unknown, actorId?: string) {
    const json = (value: unknown) => (value === null ? undefined : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue));
    await this.prisma.auditLog.create({
      data: { ...this.audit.contextFields(), actorId, action, entityType: "AttendanceDevice", entityId, beforeValue: json(before), afterValue: json(after) }
    });
  }
}
