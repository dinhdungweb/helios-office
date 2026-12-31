import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { Prisma, type AttendanceLocation } from "@prisma/client";
import { PrismaService } from "../common/prisma/prisma.service";
import { DDNS_INTERVAL_MS, resolveDdns } from "../modules/attendance/attendance-ddns";

const selection = {
  id: true, updatedAt: true, ddnsHost: true, ddnsAddresses: true, ddnsCheckedAt: true, ddnsError: true
} satisfies Prisma.AttendanceLocationSelect;
type Site = Pick<AttendanceLocation, keyof typeof selection>;

@Injectable()
export class AttendanceDdnsScheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger("AttendanceDDNS");
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    void this.run();
    this.timer = setInterval(() => void this.run(), DDNS_INTERVAL_MS);
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  async run() {
    if (this.running) return;
    this.running = true;
    try {
      const sites = await this.prisma.attendanceLocation.findMany({
        where: { status: "active", type: { in: ["ip", "wifi"] }, ddnsHost: { not: null } },
        select: selection
      });
      // Bound simultaneous DNS queries and keep one unavailable store from blocking others.
      for (let i = 0; i < sites.length; i += 8) {
        await Promise.all(sites.slice(i, i + 8).map(async site => {
          try {
            await this.sync(site);
          } catch (error) {
            this.logger.error(`Đồng bộ DDNS thất bại tại điểm ${site.id}`, error);
          }
        }));
      }
    } catch (error) {
      this.logger.error("Không đọc được danh sách điểm chấm công DDNS", error);
    } finally {
      this.running = false;
    }
  }

  private async sync(site: Site) {
    const { id, updatedAt, ddnsCheckedAt, ddnsHost, ddnsAddresses, ddnsError } = site;
    if (!ddnsHost) return;
    const result = await resolveDdns(ddnsHost);
    const changed = ddnsError !== result.ddnsError || JSON.stringify(ddnsAddresses) !== JSON.stringify(result.ddnsAddresses);
    const applied = await this.prisma.$transaction(async tx => {
      // A newer result, edit or deactivation wins. Polling must not change the operator's edit time.
      const saved = await tx.attendanceLocation.updateMany({
        where: { id, status: "active", ddnsHost, ddnsCheckedAt, updatedAt },
        data: { ...result, updatedAt }
      });
      if (!saved.count || !changed) return false;
      await tx.auditLog.create({ data: {
        source: "domain", entityType: "AttendanceLocation", entityId: id, action: "attendance_location.ddns",
        beforeValue: { ddnsHost, ddnsAddresses, ddnsError },
        afterValue: { ddnsHost, ddnsAddresses: result.ddnsAddresses, ddnsError: result.ddnsError }
      } });
      return true;
    });
    if (applied && result.ddnsError) this.logger.warn(`Điểm ${id}: ${result.ddnsError}`);
  }
}
