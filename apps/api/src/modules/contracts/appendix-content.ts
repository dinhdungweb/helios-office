import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
// CommonJS export used by both Nest and the E2E ts-jest configuration.
import sanitize = require("sanitize-html");
import { TERMINATION_REASONS } from "./contract-rules";

const color = [/^#[a-f\d]{3,8}$/i, /^rgb\(\s*\d{1,3},\s*\d{1,3},\s*\d{1,3}\s*\)$/];
export function appendixDescription(html: string) {
  const safe = sanitize(html, {
    allowedTags: [
      "div",
      "p",
      "span",
      "br",
      "b",
      "i",
      "em",
      "strong",
      "strike",
      "s",
      "u",
      "a",
      "ol",
      "ul",
      "li",
      "blockquote",
      "table",
      "thead",
      "tbody",
      "tr",
      "td",
      "th",
      "font",
      "h1",
      "h2",
      "h3"
    ],
    allowedAttributes: { "*": ["style"], a: ["href", "rel", "target"], font: ["size", "face", "color"] },
    allowedStyles: {
      "*": {
        "text-align": [/^(left|right|center|justify)$/],
        "text-decoration": [/^(underline|line-through)$/],
        "font-family": [/^[a-zA-Z0-9 ,"'_-]{1,70}$/],
        "font-size": [/^(?:[89]|[1-6][0-9]|7[0-2])(?:px|pt)$/],
        "font-weight": [/^(bold|[1-9]00)$/],
        "font-style": [/^italic$/],
        color: color,
        "background-color": color,
        "margin-left": [/^\d{1,3}px$/]
      }
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    transformTags: { a: sanitize.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer" }) }
  });
  const text = sanitize(safe.replace(/<br\s*\/?>|<\/(div|li|p|tr)>/gi, "\n").replace(/<\/td>/gi, " "), {
    allowedTags: [],
    allowedAttributes: {}
  })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .trim();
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
