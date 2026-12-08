import { Injectable, OnModuleInit } from "@nestjs/common";
import { PAYROLL_CALCULATION_QUEUE, PayrollCalculationRunsService } from "../modules/payroll/payroll-calculation-runs.service";
import { WorkerRuntime } from "./worker-runtime.service";

@Injectable()
export class PayrollCalculationProcessor implements OnModuleInit {
  constructor(private readonly runtime: WorkerRuntime, private readonly runs: PayrollCalculationRunsService) {}
  onModuleInit() {
    this.runtime.register<{ runId: string }>(PAYROLL_CALCULATION_QUEUE, async job => {
      try { await this.runs.run(job.data.runId); }
      catch {
        if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) await this.runs.fail(job.data.runId);
        // Never pass an underlying database/cipher error (potentially financial data) to queue logs.
        throw new Error("Payroll calculation interrupted; retry or inspect the authorized run status.");
      }
    }, 1);
  }
}
