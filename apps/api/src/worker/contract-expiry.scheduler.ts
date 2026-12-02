import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { ContractExpiryService } from "../modules/contracts/contract-expiry.service";

const HOUR = 3_600_000;

// Check at startup and each hour so the day's milestones survive temporary queue outages.
@Injectable()
export class ContractExpiryScheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(ContractExpiryScheduler.name);
  private timer?: NodeJS.Timeout;
  private stopped = false;

  constructor(private readonly expiry: ContractExpiryService) {}

  onModuleInit() {
    this.timer = setTimeout(() => void this.run(), 0);
  }

  onApplicationShutdown() {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private async run() {
    try {
      await this.expiry.sendDue();
    } catch (error) {
      this.logger.warn(error instanceof Error ? error.message : String(error));
    } finally {
      if (!this.stopped) this.timer = setTimeout(() => void this.run(), HOUR - Date.now() % HOUR);
    }
  }
}
