import { deliveryOutcome } from "./worker-runtime.service";
import type { ConfigService } from "@nestjs/config";
import type { PrismaService } from "../common/prisma/prisma.service";
import { EMAIL_QUEUE } from "../common/queue/queue.constants";
import type { QueueService } from "../common/queue/queue.service";
import type { NotificationDeliveryService } from "../modules/notifications/notification-delivery.service";
import { NotificationsProcessor } from "./notifications.processor";
import type { RealtimeEmitter } from "./realtime-emitter.service";
import type { WorkerRuntime } from "./worker-runtime.service";

describe("NotificationsProcessor", () => {
  const emitted: Array<{ accountId: string; event: string }> = [];
  const queued: Array<{ queue: string; data: { to: string; subject: string; html: string } }> = [];

  const processor = new NotificationsProcessor(
    {} as WorkerRuntime,
    {
      deliverInApp: async () => ({
        notifications: [
          { id: "n1", accountId: "acc-1", event: "request.approved", title: "Đơn được duyệt", body: null, link: "/user/requests", createdAt: new Date() },
          { id: "n2", accountId: "acc-2", event: "request.approved", title: "Đơn được duyệt", body: null, link: "/user/requests", createdAt: new Date() }
        ],
        emailAccountIds: ["acc-2"]
      })
    } as unknown as NotificationDeliveryService,
    { toAccount: (accountId: string, event: string) => emitted.push({ accountId, event }) } as unknown as RealtimeEmitter,
    { userAccount: { findMany: async () => [{ id: "acc-2", email: "acc2@helios.vn", displayName: "Người Hai" }] } } as unknown as PrismaService,
    { add: async (queue: string, _name: string, data: never) => queued.push({ queue, data }) } as unknown as QueueService,
    { get: (key: string) => (key === "WEB_ORIGINS" ? "https://office.helios.vn,http://localhost:3000" : undefined) } as unknown as ConfigService
  );

  it("pushes every in-app notification and queues email only for email recipients", async () => {
    const result = await processor.process({
      event: "request.approved",
      recipients: { accountIds: ["acc-1", "acc-2"] },
      title: "Đơn được duyệt",
      link: "/user/requests"
    });

    expect(result).toEqual({ inApp: 2, emailQueued: 1 });
    expect(emitted).toEqual([
      { accountId: "acc-1", event: "notification.created" },
      { accountId: "acc-2", event: "notification.created" }
    ]);
    expect(queued).toHaveLength(1);
    expect(queued[0].queue).toBe(EMAIL_QUEUE);
    expect(queued[0].data.to).toBe("acc2@helios.vn");
    expect(queued[0].data.html).toContain("https://office.helios.vn/user/requests");
  });
});

describe("CT-13 email diagnostics", () => {
  it("does not count accounts without an address as queued", async () => {
    const add = jest.fn();
    const worker = new NotificationsProcessor(
      {} as WorkerRuntime,
      { deliverInApp: async () => ({ notifications: [], emailAccountIds: ["missing","valid"] }) } as unknown as NotificationDeliveryService,
      {} as RealtimeEmitter,
      { userAccount: { findMany: async () => [
        { id:"missing",email:null,displayName:"QA" },
        { id:"valid",email:"valid@example.invalid",displayName:"QA" }
      ] } } as unknown as PrismaService,
      { add } as unknown as QueueService,
      { get: () => undefined } as unknown as ConfigService
    );
    const result = await worker.process({ channel:"email",event:"contract.expiring",recipients:{accountIds:["missing","valid"]},title:"QA" });
    expect(add).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ inApp:0, emailQueued:1 });
    expect(deliveryOutcome("notifications", result)?.message).toBe("inApp=0 emailQueued=1");
  });
  it("distinguishes a skipped job from SMTP acceptance without logging personal data", () => {
    expect(deliveryOutcome(EMAIL_QUEUE, {sent:false,reason:"smtp_disabled"})).toEqual({ warning:true, message:"email skipped (smtp_disabled)" });
    expect(deliveryOutcome(EMAIL_QUEUE, {sent:false,reason:"smtp_incomplete: host, fromEmail"})?.message).toBe("email skipped (smtp_incomplete)");
    expect(deliveryOutcome(EMAIL_QUEUE, {sent:false,reason:"private@example.invalid"})?.message).toBe("email skipped (not_sent)");
    expect(deliveryOutcome(EMAIL_QUEUE, {sent:true,messageId:"private@example.invalid"})).toEqual({ warning:false, message:"SMTP accepted" });
    expect(deliveryOutcome("exports", {sent:false})).toBeUndefined();
  });
});
