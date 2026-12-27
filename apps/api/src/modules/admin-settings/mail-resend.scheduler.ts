import { Injectable, Logger, OnModuleInit, OnApplicationShutdown, ConflictException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import { MailAccountsService } from "./mail-accounts.service";
import { readResend, retryDecision } from "./mail-resend";
import { retryQueuedMail } from "./mail-retry";

const interval = 600_000;
@Injectable()
export class MailResendScheduler implements OnModuleInit, OnApplicationShutdown {
  private timer?: NodeJS.Timeout;
  private stopped = false;
  private logger = new Logger(MailResendScheduler.name);
  constructor(
    private db: PrismaService,
    private mail: MailAccountsService,
  ) {}
  onModuleInit() {
    this.plan();
  }
  onApplicationShutdown() {
    this.stopped = true;
    clearTimeout(this.timer);
  }
  private plan() {
    if (this.stopped) return;
    this.timer = setTimeout(
      () => {
        void this.run()
          .catch(() => this.logger.warn("Không thể quét lịch sử gửi email"))
          .finally(() => this.plan());
      },
      interval - (Date.now() % interval),
    );
  }
  async run(now = Date.now()) {
    const settings = await readResend(this.db);
    if (!settings.enabled) return 0;
    // The same database serves all worker replicas. A unique slot bounds their combined batch.
    const slot = String(Math.floor(now / interval));
    const claim = await this.db.auditLog.createMany({
      data: [{ id: "mail-scan-" + slot, entityType: "MailScan", entityId: slot, action: "mail.scan" }],
      skipDuplicates: true,
    });
    if (!claim.count) return 0;
    const start = new Date(Math.max(settings.since, now - 72 * 3600000));
    const until = new Date(now - settings.delay * 60000);
    let processed = 0;
    let cursor: string | undefined;
    // Read only metadata. The encrypted payload or the original queue job stays in Redis.
    while (processed < settings.batch && !this.stopped) {
      const rows = await this.db.$queryRaw<
        {
          id: string;
          entityId: string;
          actorAccountId: string | null;
          createdAt: Date;
          afterValue: Prisma.JsonObject;
        }[]
      >`
    SELECT l.id,l."entityId",l."actorAccountId",l."createdAt",l."afterValue"
    FROM "AuditLog" l WHERE l."entityType"='MailDelivery' AND l.action='mail.failed'
    AND l."createdAt" >= ${start} AND l."createdAt" <= ${until}
    AND l."afterValue"->>'retryable'='true' AND l.id > ${cursor || ""}
    AND NOT EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."entityType" IN ('MailRetry','MailRetryStop') AND a."entityId"=l.id)
    ORDER BY l.id LIMIT 200`;
      for (const r of rows) {
        if (this.stopped || processed >= settings.batch) return processed;
        cursor = r.id;
        const m = r.afterValue;
        const first = Number(m.queueTime ?? m.firstFailure ?? r.createdAt.getTime()),
          count = Number(m.resends ?? 0);
        const decision = retryDecision(settings, r.createdAt.getTime(), first, count, now);
        if (decision === "ignore" || decision === "wait") continue;
        const stop = async (reason: string) =>
          this.db.auditLog.create({
            data: {
              entityType: "MailRetryStop",
              entityId: r.id,
              action: "mail.resend.stopped",
              afterValue: { reason },
            },
          });
        if (decision !== "due") {
          await stop(decision === "limit" ? "Đã đạt số lần gửi lại tối đa" : "Đã quá thời hạn gửi lại");
          continue;
        }
        const latest = await readResend(this.db);
        if (
          !latest.enabled ||
          latest.since !== settings.since ||
          latest.batch !== settings.batch ||
          latest.hours !== settings.hours ||
          latest.delay !== settings.delay ||
          latest.attempts !== settings.attempts
        )
          return processed;
        processed++;
        try {
          if (typeof m.queueId === "string") {
            if (/otp|reset|password|verification|two.factor/i.test(r.entityId)) {
              await stop("Không gửi lại mã xác thực");
              continue;
            }
            await retryQueuedMail(
              { id: m.queueId, time: Number(m.queueTime), attempt: Number(m.queueAttempt) },
              r.entityId,
            );
          } else {
            await this.mail.replayTest(r.id, r.entityId, r.actorAccountId, String(m.from), {
              firstFailure: first,
              resends: count + 1,
            });
          }
          await this.db.auditLog.create({
            data: {
              entityType: "MailRetry",
              entityId: r.id,
              action: "mail.resend.automatic",
              afterValue: { attempt: count + 1 },
            },
          });
        } catch (e) {
          if (e instanceof ConflictException) await stop("Thư đã xử lý, hết hạn hoặc không còn quyền gửi");
          else this.logger.warn("Không thể xử lý một thư trong lượt gửi lại");
        }
      }
      if (rows.length < 200) break;
    }
    return processed;
  }
}
