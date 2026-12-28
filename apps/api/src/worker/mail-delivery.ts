import { slipDefaults, slipLanguage } from "../modules/admin-settings/payslip-defaults";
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
  if (!cycle) return;
  const templates = new Map(
    items.map((i) => [
      i.key.split(".").pop(),
      i.payload as unknown as { subject: string; html: string; heading?: string; footer?: string },
    ]),
  );
  const people = await db.userAccount.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      employee: { select: { title: true, fullName: true, department: { select: { id: true, name: true } } } },
    },
  });
  const staff = new Map(people.map((p) => [p.id, p.employee]));
  const langs = new Map(prefs.map((p) => [p.accountId, slipLanguage(p.value)]));
  const needBranches = people.some((p) => p.employee?.department?.id);
  const units = needBranches
    ? await db.department.findMany({
        select: { id: true, parentId: true, name: true, departmentType: true, permissionStructure: true },
      })
    : [];
  const org = new Map(units.map((u) => [u.id, u]));
  function branch(id?: string) {
    const seen = new Set<string>();
    let unit = id ? org.get(id) : undefined;
    while (unit && !seen.has(unit.id)) {
      if (unit.permissionStructure === "branch" || /^(branch|chi nhánh)$/iu.test(unit.departmentType || ""))
        return unit.name;
      seen.add(unit.id);
      unit = unit.parentId ? org.get(unit.parentId) : undefined;
    }
    return "";
  }
  return (id: string, name: string) => {
    const lang = langs.get(id) || "vi";
    const item = templates.get(lang) ?? templates.get("vi") ?? slipDefaults.get(lang);
    if (!item) return;
    const person = staff.get(id);
    const fields: Record<string, string> = {
      month: String(cycle.periodStart.getUTCMonth() + 1),
      year: String(cycle.periodStart.getUTCFullYear()),
      name,
      full_name: person?.fullName || name,
      branch: branch(person?.department?.id),
      department: person?.department?.name || "",
      position: person?.title || "",
    };
    const replace = (s: string) =>
      s.replace(/\{(month|year|name|full_name|branch|department|position)\}/g, (_, key) =>
        fields[key].replace(/[<>&"'\r\n]/g, ""),
      );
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
    : result.reason === "smtp_partial"
      ? "Máy chủ chỉ nhận một phần địa chỉ. Không gửi lại để tránh trùng thư."
      : result.reason === "smtp_disabled"
        ? "SMTP đã tắt"
        : result.reason?.startsWith("smtp_incomplete")
          ? "Thiếu cấu hình SMTP"
          : "Không gửi được thư";
  let resends = 0;
  if (ref && ref.attempt > 1 && !result.sent) {
    const previous = await db.auditLog.findFirst({
      where: {
        entityType: "MailDelivery",
        entityId: event,
        action: "mail.failed",
        AND: [
          { afterValue: { path: ["queueId"], equals: ref.id } },
          { afterValue: { path: ["queueTime"], equals: ref.time } },
        ],
      },
      orderBy: { createdAt: "desc" },
      select: { afterValue: true },
    });
    if (previous) resends = Number((previous.afterValue as { resends?: number })?.resends ?? 0) + 1;
  }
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
        ...(!result.sent &&
        result.reason !== "smtp_partial" &&
        ref &&
        !/otp|reset|password|verification|two.factor/i.test(event)
          ? { queueId: ref.id, queueTime: ref.time, queueAttempt: ref.attempt, retryable: true, resends }
          : {}),
      },
    },
  });
}
