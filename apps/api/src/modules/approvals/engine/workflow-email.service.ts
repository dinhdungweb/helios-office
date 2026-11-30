import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../../common/prisma/prisma.service";
import { EMAIL_QUEUE } from "../../../common/queue/queue.constants";
import { QueueService } from "../../../common/queue/queue.service";
import type { EmailAttachment } from "./flow";

// One email of an email node (AP-26), as queued for the worker's EmailProcessor.
export type WorkflowEmailJob = {
  accountId: string;
  event: "approval.workflow_email";
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
  html: string;
  // Read from object storage by the worker and attached to the message.
  attachments: Array<{ fileId: string; fileName: string }>;
};

export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

// AP-26 / AP-23: an email node sends a real email — To / CC / BCC resolved to people of the org,
// the node's (sanitised, AP-25) content, a link to the request, and the workflow's attached files.
// People without an active account email are left out. Runs after the request's transaction commits.
@Injectable()
export class WorkflowEmailService {
  private readonly logger = new Logger(WorkflowEmailService.name);
  private readonly webOrigin: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    config: ConfigService
  ) {
    const origins = [config.get<string>("WEB_ORIGIN"), ...(config.get<string>("WEB_ORIGINS") ?? "").split(",")];
    this.webOrigin = (origins.map((origin) => origin?.trim()).find(Boolean) ?? "http://localhost:3000").replace(/\/+$/, "");
  }

  async send(input: {
    workflowVersionId: string | null;
    toIds: string[];
    ccIds: string[];
    bccIds: string[];
    subject: string;
    contentHtml: string;
    contentText: string;
    link: string;
    attachments: EmailAttachment[];
  }) {
    const emails = await this.emailsOf([...input.toIds, ...input.ccIds, ...input.bccIds]);
    const pick = (ids: string[]) => [...new Set(ids.map((id) => emails.get(id)).filter((email): email is string => Boolean(email)))];
    const to = pick(input.toIds);
    const cc = pick(input.ccIds).filter((email) => !to.includes(email));
    const bcc = pick(input.bccIds).filter((email) => !to.includes(email) && !cc.includes(email));
    if (to.length + cc.length + bcc.length === 0) return { queued: false, reason: "no_recipient_email" };

    const attachments = await this.readyAttachments(input.workflowVersionId, input.attachments);
    const url = `${this.webOrigin}${input.link}`;
    const job: WorkflowEmailJob = {
      accountId: "",
      event: "approval.workflow_email",
      // Nobody in To (only CC / BCC): the first CC becomes the recipient.
      to: to.length > 0 ? to : cc.length > 0 ? cc.slice(0, 1) : bcc.slice(0, 1),
      cc: to.length > 0 ? cc : cc.slice(1),
      bcc: to.length > 0 || cc.length > 0 ? bcc : bcc.slice(1),
      subject: input.subject,
      text: [input.contentText, "", `Xem chi tiết: ${url}`].join("\n"),
      html: [
        input.contentHtml || `<p>${escapeHtml(input.subject)}</p>`,
        `<p><a href="${escapeHtml(url)}" style="display:inline-block;padding:10px 16px;background:#30363d;color:#ffffff;border-radius:6px;text-decoration:none">Xem chi tiết</a></p>`,
        `<p style="color:#6b7280;font-size:12px">Email tự động từ quy trình duyệt của Helios Office.</p>`
      ].join(""),
      attachments
    };
    try {
      await this.queue.add(EMAIL_QUEUE, job.event, job);
      return { queued: true };
    } catch (error) {
      this.logger.error(`Could not queue the workflow email "${input.subject}"`, error as Error);
      return { queued: false, reason: "queue_unavailable" };
    }
  }

  private async emailsOf(employeeIds: string[]) {
    const rows = await this.prisma.employee.findMany({
      where: { id: { in: [...new Set(employeeIds)] } },
      select: { id: true, userAccount: { select: { email: true, accountStatus: true } } }
    });
    return new Map(rows.filter((row) => row.userAccount?.email && row.userAccount.accountStatus === "active").map((row) => [row.id, row.userAccount!.email]));
  }

  // Only uploaded files of this workflow; anything else named in the diagram is skipped.
  private async readyAttachments(workflowVersionId: string | null, wanted: EmailAttachment[]) {
    if (!workflowVersionId || wanted.length === 0) return [];
    const version = await this.prisma.approvalWorkflowVersion.findUnique({ where: { id: workflowVersionId }, select: { workflowId: true } });
    if (!version) return [];
    const files = await this.prisma.storedFile.findMany({
      where: { id: { in: wanted.map((item) => item.fileId) }, purpose: "workflow_attachment", ownerId: version.workflowId, status: "ready" },
      select: { id: true, fileName: true, size: true }
    });
    let total = 0;
    const result: Array<{ fileId: string; fileName: string }> = [];
    for (const file of files) {
      total += file.size;
      if (total > MAX_ATTACHMENT_BYTES) {
        this.logger.warn(`Workflow email attachments exceed ${MAX_ATTACHMENT_BYTES} bytes; ${file.fileName} and later files left out`);
        break;
      }
      result.push({ fileId: file.id, fileName: file.fileName });
    }
    return result;
  }
}
