import { ConflictException, ServiceUnavailableException } from "@nestjs/common";
import { Queue } from "bullmq";
import Redis from "ioredis";
import { DEFAULT_REDIS_URL, EMAIL_QUEUE, QUEUE_PREFIX } from "../../common/queue/queue.constants";
import { SettingsSecretService } from "../../common/settings-secret.service";
import type { SendMailDto } from "./mail-settings.dto";

const ttl = 86400;
export function expiredMail() {
  return new ConflictException("Thư đã được xử lý, hết hạn hoặc không còn đủ dữ liệu để gửi lại.");
}

// Only the original failed message can be retried. Never accept a recipient or body from the retry request.
async function withRedis<T>(fn: (redis: Redis) => Promise<T>) {
  const redis = new Redis(process.env.REDIS_URL || DEFAULT_REDIS_URL, {
    lazyConnect: true,
    connectTimeout: 2500,
    maxRetriesPerRequest: 1,
    retryStrategy: () => null,
  });
  redis.on("error", () => {
    /* surface an error without logging connection data */
  });
  try {
    await redis.connect();
    return await fn(redis);
  } catch (e) {
    if (e instanceof ConflictException) throw e;
    throw new ServiceUnavailableException("Chưa thể kết nối hàng đợi gửi thư.");
  } finally {
    redis.disconnect();
  }
}

const key = (id: string) => QUEUE_PREFIX + ":mail-retry:" + id;
export async function rememberMail(id: string, dto: SendMailDto, secrets: SettingsSecretService, seconds = ttl) {
  const encrypted = secrets.encrypt(JSON.stringify(dto));
  await withRedis((redis) => redis.set(key(id), JSON.stringify(encrypted), "EX", seconds, "NX"));
}
export async function takeMail(id: string, secrets: SettingsSecretService) {
  const encrypted = await withRedis((redis) => redis.getdel(key(id)));
  if (!encrypted) throw expiredMail();
  return JSON.parse(secrets.decrypt(JSON.parse(encrypted))) as SendMailDto;
}
export async function retryQueuedMail(ref: { id: string; time: number; attempt: number }, event: string) {
  return withRedis(async (redis) => {
    const queue = new Queue(EMAIL_QUEUE, { connection: redis, prefix: QUEUE_PREFIX });
    try {
      const job = await queue.getJob(ref.id);
      if (!job || job.timestamp !== ref.time || job.attemptsMade !== ref.attempt || job.data?.event !== event)
        throw expiredMail();
      const status = await job.getState();
      if (status !== "failed" && !(status === "completed" && job.returnvalue?.sent === false)) throw expiredMail();
      // BullMQ atomically moves a terminal job out of its original set; a concurrent retry cannot enqueue twice.
      try {
        await job.retry(status);
      } catch {
        throw expiredMail();
      }
    } finally {
      await queue.close();
    }
  });
}
