import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { ApprovalOverdueService } from "../modules/approvals/engine/approval-overdue.service";

const FIRST_RUN_DELAY_MS = 45_000;
const INTERVAL_MS = 5 * 60_000;

// AP-21 / AU-21: every 5 minutes, reminders before and after approval deadlines, overdue actions
// (auto approve / reject, substitute) and delegations whose period has started. Steps are claimed
// with conditional updates, so overlapping runs or several workers do not act twice.
@Injectable()
export class ApprovalOverdueScheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger("ApprovalOverdue");
  private timers: NodeJS.Timeout[] = [];

  constructor(private readonly overdue: ApprovalOverdueService) {}

  onModuleInit() {
    this.timers.push(setTimeout(() => void this.run(), FIRST_RUN_DELAY_MS));
    this.timers.push(setInterval(() => void this.run(), INTERVAL_MS));
  }

  onApplicationShutdown() {
    this.timers.forEach((timer) => clearTimeout(timer));
  }

  async run() {
    try {
      const result = await this.overdue.tick();
      if (Object.values(result).some((value) => value > 0)) this.logger.log(`Approval deadlines: ${JSON.stringify(result)}`);
    } catch (error) {
      this.logger.warn(`Approval deadline run failed: ${error instanceof Error ? error.message : error}`);
    }
  }
}
