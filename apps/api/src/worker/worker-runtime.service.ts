import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Job, Processor, Worker } from "bullmq";
import IORedis from "ioredis";
import {
  DEFAULT_REDIS_URL,
  EMAIL_QUEUE,
  NOTIFICATIONS_QUEUE,
  QUEUE_PREFIX,
  WORKER_HEARTBEAT_INTERVAL_MS,
  WORKER_HEARTBEAT_KEY,
  WORKER_HEARTBEAT_TTL_SECONDS
} from "../common/queue/queue.constants";

// Owns the worker process's Redis connection, its BullMQ workers and the heartbeat /health reads.
// Processors register themselves in onModuleInit via `register`.
@Injectable()
export class WorkerRuntime implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger("Worker");
  private readonly workers: Worker[] = [];
  private readonly connection: IORedis;
  private heartbeat?: NodeJS.Timeout;

  constructor(config: ConfigService) {
    // BullMQ workers need blocking commands, hence maxRetriesPerRequest: null.
    this.connection = new IORedis(config.get<string>("REDIS_URL") || DEFAULT_REDIS_URL, { maxRetriesPerRequest: null });
    this.connection.on("error", (error) => this.logger.warn(`Redis: ${error.message}`));
  }

  register<T>(queueName: string, processor: (job: Job<T>) => Promise<unknown>, concurrency = 5) {
    const worker = new Worker<T>(queueName, processor as Processor<T>, {
      connection: this.connection.duplicate(),
      prefix: QUEUE_PREFIX,
      concurrency
    });

    worker.on("failed", (job, error) =>
      this.logger.error(`${queueName}#${job?.id} ${job?.name} failed (attempt ${job?.attemptsMade}): ${error.message}`)
    );
    worker.on("completed", (job, result: unknown) => {
      const label = `${queueName}#${job.id} ${job.name}`;
      const outcome = deliveryOutcome(queueName, result);
      if (outcome?.warning) this.logger.warn(`${label} ${outcome.message}`);
      else this.logger.log(`${label} ${outcome?.message ?? "done"}`);
    });
    this.workers.push(worker);
    this.logger.log(`Listening on queue "${queueName}"`);
  }

  async onModuleInit() {
    const beat = () =>
      this.connection
        .set(WORKER_HEARTBEAT_KEY, new Date().toISOString(), "EX", WORKER_HEARTBEAT_TTL_SECONDS)
        .catch((error: Error) => this.logger.warn(`Heartbeat failed: ${error.message}`));

    await beat();
    this.heartbeat = setInterval(beat, WORKER_HEARTBEAT_INTERVAL_MS);
  }

  async onApplicationShutdown() {
    clearInterval(this.heartbeat);
    await Promise.allSettled(this.workers.map((worker) => worker.close()));
    await this.connection.del(WORKER_HEARTBEAT_KEY).catch(() => undefined);
    this.connection.disconnect();
  }
}

// A finished queue job may have skipped SMTP. Never log addresses, message content or provider responses.
export function deliveryOutcome(queue: string, value: unknown) {
  if (!value || typeof value !== "object") return;
  if (queue === EMAIL_QUEUE && "sent" in value) {
    if (value.sent === true) return { warning: false, message: "SMTP accepted" };
    if (value.sent !== false) return;
    const reason = "reason" in value && typeof value.reason === "string" ? value.reason : "";
    const code = reason === "smtp_disabled" ? reason : reason.startsWith("smtp_incomplete:") ? "smtp_incomplete" : "not_sent";
    return { warning: true, message: "email skipped (" + code + ")" };
  }
  if (queue === NOTIFICATIONS_QUEUE && "emailQueued" in value && typeof value.emailQueued === "number"
    && "inApp" in value && typeof value.inApp === "number") {
    return { warning: false, message: "inApp=" + value.inApp + " emailQueued=" + value.emailQueued };
  }
}
