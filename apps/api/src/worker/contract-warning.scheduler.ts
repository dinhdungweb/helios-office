import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { ContractWarningsService } from "../modules/contracts/contract-warnings.service";

@Injectable()
export class ContractWarningScheduler implements OnApplicationShutdown, OnModuleInit {
  constructor(private readonly warnings: ContractWarningsService) {}
  private timer?: NodeJS.Timeout;
  private stopped = false;
  private installed = false;
  onModuleInit() {
    this.timer = setTimeout(() => void this.tick(), 0);
  }
  onApplicationShutdown() {
    this.stopped = true;
    clearTimeout(this.timer);
  }
  private async tick() {
    try {
      if (!this.installed) {
        await this.warnings.installPresets();
        this.installed = true;
      }
      await this.warnings.scan();
    } catch (error) {
      new Logger(ContractWarningScheduler.name).warn(error instanceof Error ? error.message : String(error));
    } finally {
      if (!this.stopped) this.timer = setTimeout(() => void this.tick(), 60000 - (Date.now() % 60000));
    }
  }
}
