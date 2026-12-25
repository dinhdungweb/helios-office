import { logDelivery } from "./mail-delivery";
import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ObjectStorageService } from "../common/files/object-storage.service";
import { PrismaService } from "../common/prisma/prisma.service";
import { EMAIL_QUEUE } from "../common/queue/queue.constants";
import { AdminSettingsService } from "../modules/admin-settings/admin-settings.service";
import { MAX_ATTACHMENT_BYTES, type WorkflowEmailJob } from "../modules/approvals/engine/workflow-email.service";
import type { NotificationEmailJob } from "../modules/notifications/notification-email";
import { WorkerRuntime } from "./worker-runtime.service";

type EmailJob = NotificationEmailJob | WorkflowEmailJob;

// Sends queued emails with the SMTP settings from Cài đặt > SMTP. Transport errors throw, so BullMQ
// retries (3 attempts, exponential backoff); SMTP switched off is reported, not retried.
// Workflow emails (AP-26) also carry CC / BCC and files read from object storage.
@Injectable()
export class EmailProcessor implements OnModuleInit {
  private readonly logger = new Logger(EmailProcessor.name);

  constructor(
    private readonly runtime: WorkerRuntime,
    private readonly adminSettings: AdminSettingsService,
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorageService,
  ) {}

  onModuleInit() {
    this.runtime.register<EmailJob>(
      EMAIL_QUEUE,
      (job) =>
        this.send(
          job.data,
          job.id
            ? {
                id: job.id,
                time: job.timestamp,
                attempt: job.attemptsMade + 1,
                final: job.attemptsMade + 1 >= (job.opts.attempts || 1),
              }
            : undefined,
        ),
      2,
    );
  }

  async send(data: EmailJob, ref?: { id: string; time: number; attempt: number; final: boolean }) {
    const record = (result: { sent: boolean; reason?: string }) =>
      !result.sent && !result.reason && ref && !ref.final
        ? Promise.resolve()
        : logDelivery(this.prisma, data.event, data.to, result, ref).catch(() =>
            this.logger.warn("Không ghi được lịch sử gửi email."),
          );
    try {
      const result = await this.deliver(data);
      await record(result);
      return result;
    } catch (error) {
      await record({ sent: false });
      throw error;
    }
  }

  private async deliver(data: EmailJob) {
    if (data.event !== "approval.workflow_email") {
      return this.adminSettings.sendEmail({ to: data.to, subject: data.subject, text: data.text, html: data.html });
    }
    const workflow = data as WorkflowEmailJob;
    return this.adminSettings.sendEmail({
      to: workflow.to,
      cc: workflow.cc,
      bcc: workflow.bcc,
      subject: workflow.subject,
      text: workflow.text,
      html: workflow.html,
      attachments: await this.attachments(workflow.attachments ?? []),
    });
  }

  // Files still ready in storage; a file deleted since the job was queued is left out.
  private async attachments(wanted: WorkflowEmailJob["attachments"]) {
    if (wanted.length === 0) return [];
    const files = await this.prisma.storedFile.findMany({
      where: { id: { in: wanted.map((item) => item.fileId) }, purpose: "workflow_attachment", status: "ready" },
      select: { id: true, objectKey: true, fileName: true, mimeType: true, size: true },
    });
    const result: Array<{ filename: string; content: Buffer; contentType: string }> = [];
    let total = 0;
    for (const file of files) {
      total += file.size;
      if (total > MAX_ATTACHMENT_BYTES) {
        this.logger.warn(`Attachments over ${MAX_ATTACHMENT_BYTES} bytes, ${file.fileName} left out`);
        break;
      }
      result.push({ filename: file.fileName, content: await this.storage.get(file.objectKey), contentType: file.mimeType });
    }
    return result;
  }
}
