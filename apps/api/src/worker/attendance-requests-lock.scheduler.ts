import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { AttendancePeriodService } from "../modules/attendance/attendance-period.service";

const FIRST_RUN_DELAY_MS = 45_000;
const INTERVAL_MS = 15 * 60_000;

// AT-41: "Chốt đơn từ: Tự động" (1Office). Every 15 minutes, lock requests of the month that ended
// the configured number of days ago; the conditional update keeps it to once across workers.
@Injectable()
export class AttendanceRequestsLockScheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger("AttendanceRequestsLock");
  private timers: NodeJS.Timeout[] = [];

  constructor(private readonly periods: AttendancePeriodService) {}

  onModuleInit() {
    this.timers.push(setTimeout(() => void this.run(), FIRST_RUN_DELAY_MS));
    this.timers.push(setInterval(() => void this.run(), INTERVAL_MS));
  }

  onApplicationShutdown() {
    this.timers.forEach((timer) => clearTimeout(timer));
  }

  async run() {
    try {
      const month = await this.periods.autoLockRequests();
      if (month) this.logger.log(`Requests of ${month} locked automatically`);
    } catch (error) {
      this.logger.warn(`Automatic Chốt đơn failed: ${error instanceof Error ? error.message : error}`);
    }
  }
}
