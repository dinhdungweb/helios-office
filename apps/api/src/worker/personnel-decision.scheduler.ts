import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { PersonnelDecisionsService } from "../modules/personnel-decisions/personnel-decisions.service";

const FIRST_RUN_DELAY_MS = 60_000;
const INTERVAL_MS = 30 * 60_000;

// HR-19: every 30 minutes, approved personnel decisions whose effective date has come are applied
// (new terms, salary, work history). Each one is applied once, inside its own transaction.
@Injectable()
export class PersonnelDecisionScheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger("PersonnelDecisions");
  private timers: NodeJS.Timeout[] = [];

  constructor(private readonly decisions: PersonnelDecisionsService) {}

  onModuleInit() {
    this.timers.push(setTimeout(() => void this.run(), FIRST_RUN_DELAY_MS));
    this.timers.push(setInterval(() => void this.run(), INTERVAL_MS));
  }

  onApplicationShutdown() {
    this.timers.forEach((timer) => clearTimeout(timer));
  }

  async run() {
    try {
      const result = await this.decisions.applyDue();
      if (result.applied) this.logger.log(`Personnel decisions applied: ${result.applied}`);
    } catch (error) {
      this.logger.warn(`Personnel decision run failed: ${error instanceof Error ? error.message : error}`);
    }
  }
}
