import { PrismaService } from "../common/prisma/prisma.service";
import { cleanWarningEmail } from "../common/html/warning-email";
import type { NotifyInput } from "../modules/notifications/notification-delivery.service";

export async function payslipMessage(db: PrismaService, input: NotifyInput, ids: string[]) {
  if (input.event !== "payslip.published" || !ids.length) return;
  const cycleId = new URLSearchParams(input.link?.split("?")[1]).get("cycle");
  if (!cycleId) return;
  const [cycle, items, prefs] = await Promise.all([
    db.payrollCycle.findUnique({ where: { id: cycleId }, select: { periodStart: true } }),
    db.adminSetting.findMany({
      where: { key: { startsWith: "email-template:wage.payslip." } },
      select: { key: true, payload: true },
    }),
    db.userPreference.findMany({
      where: { scope: "language", accountId: { in: ids } },
      select: { accountId: true, value: true },
    }),
  ]);
  if (!cycle || !items.length) return;
  const templates = new Map(
    items.map((i) => [
      i.key.split(".").pop(),
      i.payload as unknown as { subject: string; html: string; heading?: string; footer?: string },
    ]),
  );
  const people = await db.userAccount.findMany({
    where: { id: { in: ids } },
    select: { id: true, employee: { select: { title: true, department: { select: { name: true } } } } },
  });
  const staff = new Map(people.map((p) => [p.id, p.employee]));
  const langs = new Map(prefs.map((p) => [p.accountId, String(p.value)]));
  return (id: string, name: string) => {
    const item = templates.get(langs.get(id) || "vi") ?? templates.get("vi");
    if (!item) return;
    const person = staff.get(id);
    const fields: Record<string, string> = {
      month: String(cycle.periodStart.getUTCMonth() + 1),
      year: String(cycle.periodStart.getUTCFullYear()),
      name,
      full_name: name,
      department: person?.department.name || "",
      position: person?.title || "",
    };
    const replace = (s: string) =>
      s.replace(/\{(month|year|name|full_name|department|position)\}/g, (_, key) => fields[key].replace(/[<>&"'\r\n]/g, ""));
    const richBody = cleanWarningEmail(replace([item.heading, item.html, item.footer].filter(Boolean).join("")));
    return { title: replace(item.subject) || input.title, body: richBody.replace(/<[^>]*>/g, " "), richBody };
  };
}

// Keep confidential workflow, warning and payroll bodies out of shared administration logs.
export async function logDelivery(
  db: PrismaService,
  event: string,
  to: string | string[],
  result: { sent: boolean; reason?: string },
  ref?: { id: string; time: number; attempt: number },
) {
  const smtp = await db.adminSetting.findUnique({ where: { key: "smtp" }, select: { payload: true } });
  const from = smtp?.payload as { fromEmail?: string; provider?: string } | null;
  const reason = result.sent
    ? ""
    : result.reason === "smtp_disabled"
      ? "SMTP đã tắt"
      : result.reason?.startsWith("smtp_incomplete")
        ? "Thiếu cấu hình SMTP"
        : "Không gửi được thư";
  await db.auditLog.create({
    data: {
      entityType: "MailDelivery",
      entityId: event,
      action: result.sent ? "mail.sent" : "mail.failed",
      afterValue: {
        object: "Hệ thống",
        subject: event,
        from: from?.fromEmail || "",
        provider: from?.provider || "",
        to: [to].flat().join(", "),
        reason,
        ...(!result.sent && ref && !/otp|reset|password|verification|two.factor/i.test(event)
          ? { queueId: ref.id, queueTime: ref.time, queueAttempt: ref.attempt, retryable: true }
          : {}),
      },
    },
  });
}
