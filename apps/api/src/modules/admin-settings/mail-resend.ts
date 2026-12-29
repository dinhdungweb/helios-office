import { BadRequestException } from "@nestjs/common";
import { IsBoolean, IsIn, IsOptional, Matches } from "class-validator";
import type { Prisma } from "@prisma/client";
export const resendKey = "mail-resend";
export class MailResendDto {
  @IsBoolean() enabled: boolean;
  @IsIn([1, 2, 3, 5]) attempts: number;
  @IsIn([5, 15, 30, 60]) delay: number;
  @IsIn([6, 12, 24, 72]) hours: number;
  @IsIn([20, 50, 100, 200]) batch: number;
}
export const defaultResend: MailResendDto = { enabled: false, attempts: 3, delay: 15, hours: 24, batch: 50 };
export async function readResend(db: Prisma.TransactionClient) {
  const found = await db.adminSetting.findUnique({ where: { key: resendKey }, select: { payload: true } });
  const raw = found?.payload as (MailResendDto & { since?: number }) | null;
  if (
    !raw ||
    ![1, 2, 3, 5].includes(raw.attempts) ||
    ![5, 15, 30, 60].includes(raw.delay) ||
    ![6, 12, 24, 72].includes(raw.hours) ||
    ![20, 50, 100, 200].includes(raw.batch)
  )
    return { ...defaultResend, since: 0 };
  return {
    enabled: raw.enabled === true && Number(raw.since) > 0,
    attempts: raw.attempts,
    delay: raw.delay,
    hours: raw.hours,
    batch: raw.batch,
    since: Number(raw.since) || 0,
  };
}
export function retryDecision(
  policy: MailResendDto & { since: number },
  created: number,
  first: number,
  count: number,
  now: number,
) {
  if (!policy.enabled || first < policy.since || !Number.isFinite(first) || !Number.isInteger(count) || count < 0)
    return "ignore";
  if (count >= policy.attempts) return "limit";
  if (now - first >= policy.hours * 3600000) return "expired";
  return now - created >= policy.delay * 60000 * 2 ** count ? "due" : "wait";
}

// The shared activity menu filters by operation, not by the new switch value.
// Keep the two value filters for existing API consumers.
const activityActions = ["create", "update", "delete", "status", "enabled", "disabled"] as const;
export class ResendFilterDto {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) from?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) to?: string;
  @IsOptional() @IsIn(activityActions) action?: (typeof activityActions)[number];
}
export function resendActivityWhere({ from, to, action }: ResendFilterDto): Prisma.AuditLogWhereInput {
  const day = (s: string) => {
    const start = new Date(s + "T00:00:00+07:00");
    if (!Number.isFinite(start.getTime()) || new Date(start.getTime() + 7 * 3600000).toISOString().slice(0, 10) !== s)
      throw new BadRequestException("Ngày không hợp lệ.");
    return start.getTime();
  };
  if (from && to && from > to) throw new BadRequestException("Từ ngày phải trước hoặc bằng Đến ngày.");
  return {
    entityType: "MailResendSettings",
    entityId: resendKey,
    action: "mail.resend.updated",
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: new Date(day(from)) } : {}),
            ...(to ? { lt: new Date(day(to) + 86400000) } : {}),
          },
        }
      : {}),
    // This singleton only records edits (including turning the switch on or off).
    ...(action === "enabled" || action === "disabled"
      ? { afterValue: { path: ["enabled"], equals: action === "enabled" } }
      : action && action !== "update"
        ? { id: { in: [] } }
        : {}),
  };
}
