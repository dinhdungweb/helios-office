import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { sanitizeFormattedText } from "../../common/sanitize-formatted-text";
import { TERMINATION_REASONS } from "./contract-rules";

export function appendixDescription(html: string) {
  const { text, html: safe } = sanitizeFormattedText(html);
  if (text.length > 5000 || safe.length > 40000)
    throw new BadRequestException("Mô tả quá dài. Tối đa 5.000 ký tự nội dung.");
  return { text, html: safe };
}

export type AppendixTermination = {
  date: string;
  reason: (typeof TERMINATION_REASONS)[number];
  originalEnd: string | null;
  resignationId: string | null;
  resignationName: string | null;
};
export function appendixMeta(changes: Prisma.JsonValue) {
  const data = (changes ?? {}) as Prisma.JsonObject;
  const termination = data.termination as AppendixTermination | undefined;
  return {
    termination: termination && TERMINATION_REASONS.includes(termination.reason) ? termination : null,
    noteHtml: typeof data.noteHtml === "string" ? appendixDescription(data.noteHtml).html : null
  };
}
export function applicableReasons(
  departmentId: string,
  positionId: string | null,
  accountId: string
): Prisma.EmployeeEmploymentReasonWhereInput {
  return {
    active: true,
    OR: [
      { departmentIds: { isEmpty: true }, positionIds: { isEmpty: true }, accountIds: { isEmpty: true } },
      { departmentIds: { has: departmentId } },
      ...(positionId ? [{ positionIds: { has: positionId } }] : []),
      { accountIds: { has: accountId } }
    ]
  };
}
