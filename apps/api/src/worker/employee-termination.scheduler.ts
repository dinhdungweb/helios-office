import {EmployeeEmploymentService} from "../modules/employees/employee-employment.service";
import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { EmployeeLifecycleService } from "../modules/employees/employee-lifecycle.service";

const MINUTE_MS = 60_000;

// Vietnam's civil midnight falls on a minute boundary. Run at startup to catch up, then at each
// minute boundary so a late worker restart or a transient Keycloak failure can be retried.
@Injectable()
export class EmployeeTerminationScheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(EmployeeTerminationScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;

  constructor(private readonly lifecycle: EmployeeLifecycleService,private readonly employment:EmployeeEmploymentService) {}

  onModuleInit() {
    this.timer = setTimeout(() => void this.run(), 0);
  }

  onApplicationShutdown() {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private async run() {
    try {
      await this.lifecycle.processDue();
      await this.employment.processDue();
    } catch (error) {
      this.logger.warn(error instanceof Error ? error.message : String(error));
    } finally {
      if (!this.stopped) this.timer = setTimeout(() => void this.run(), MINUTE_MS - Date.now() % MINUTE_MS);
    }
  }
}
