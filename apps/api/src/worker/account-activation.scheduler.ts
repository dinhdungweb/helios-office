import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { AccountAccessService } from "../modules/account-access/account-access.service";

@Injectable()
export class AccountActivationScheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(AccountActivationScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly accounts: AccountAccessService) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.run(), 60_000);
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  async run() {
    if (this.running) return;
    this.running = true;
    try {
      await this.accounts.activateDueAccounts();
    } catch (error) {
      this.logger.warn(`Account activation failed: ${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      this.running = false;
    }
  }
}
