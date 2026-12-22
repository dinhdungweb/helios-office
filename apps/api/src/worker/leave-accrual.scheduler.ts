import { CompensationReports } from "../modules/leave/compensation-reports";
import { LeavePolicyAccrualService } from "../modules/leave/leave-policy-accrual.service";
import { Injectable, Logger, Optional, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { LeaveReportService } from "../modules/leave/leave-report.service";
import { LeaveBalancesService } from "../modules/leave/leave-balances.service";

const FIRST_RUN_DELAY_MS = 60_000;
const INTERVAL_MS = 60 * 60_000;

// LV-13 / LV-14: every hour, brings annual leave up to the month's accrual, carries last year's
// days over and expires unused carried-over days. Ledger source keys make reruns harmless.
@Injectable()
export class LeaveAccrualScheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger("LeaveAccrual");
  private timers: NodeJS.Timeout[] = [];

  constructor(private readonly balances: LeaveBalancesService, private readonly reports: LeaveReportService, private readonly policies: LeavePolicyAccrualService,@Optional() private readonly compensation?:CompensationReports) {}

  onModuleInit() {
    this.timers.push(setTimeout(() => void this.run(), FIRST_RUN_DELAY_MS));
    this.timers.push(setInterval(() => void this.run(), INTERVAL_MS));
    this.timers.push(setInterval(() => void this.runPolicies(), 60_000));
  }

  onApplicationShutdown() {
    this.timers.forEach((timer) => clearTimeout(timer));
  }

  private async runPolicies() {
    try { await this.policies.runDue(); await this.reports.applyDue(); }
    catch (error) { this.logger.warn(`Policy refresh failed: ${error instanceof Error ? error.message : error}`); }
  }

  async run() {
    try { await this.compensation?.autoClose(); }
    catch (error) { this.logger.warn("Compensation close failed: "+String(error)); }
    try {
      const policy = await this.policies.runDue();
      if (policy.busy) return;
      const result = await this.balances.tick(new Date(), policy.managedIds);
      await this.reports.applyDue();
      if (result.accrued + result.carried + result.expired > 0) this.logger.log(`Leave balances: ${JSON.stringify(result)}`);
    } catch (error) {
      this.logger.warn(`Leave accrual failed: ${error instanceof Error ? error.message : error}`);
    }
  }
}
