import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

export const formRequestTypes = ["leave", "absence", "overtime", "checkin_out", "shift_change", "shift_extension", "shift_registration", "resignation", "business_trip", "work_regime", "proposal"] as const;
export const requestFieldKinds = ["text", "number", "date", "choice"] as const;
export type RequestFormField = { key: string; label: string; kind: (typeof requestFieldKinds)[number]; required: boolean; options: string[] };
export type StoredRequestExtras = { fields: Array<{ key: string; label: string; value: string }>; relatedRequestIds: string[] };

export const formFieldsKey = (type: string) => `requests.form_fields.${type}`;

export async function getRequestFormFields(db: Pick<Prisma.TransactionClient, "adminSetting">, type: string) {
  const row = await db.adminSetting.findUnique({ where: { key: formFieldsKey(type) }, select: { payload: true } });
  return Array.isArray(row?.payload) ? row.payload as unknown as RequestFormField[] : [];
}

function record(value: unknown) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function validDate(value: string) {
  const date = new Date(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isValid(field: RequestFormField, value: string) {
  switch (field.kind) {
    case "number": return /^-?\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value));
    case "date": return validDate(value);
    case "choice": return field.options.includes(value);
    default: return true;
  }
}

export async function prepareRequestFormExtras(
  tx: Prisma.TransactionClient, type: string, raw: unknown, actorId: string, existing?: { id: string; payload: Prisma.JsonValue }
): Promise<StoredRequestExtras | undefined> {
  if (!formRequestTypes.some((item) => item === type)) return undefined;
  const definitions = await getRequestFormFields(tx, type);
  const previous = record(record(existing?.payload)?.formExtras) as StoredRequestExtras | null;
  const extras = record(raw);
  const values = extras ? record(extras.fields) : Object.fromEntries((previous?.fields ?? []).map(({ key, value }) => [key, value]));
  const ids = extras ? extras.relatedRequestIds : previous?.relatedRequestIds ?? [];
  if ((raw !== undefined && !extras) || !values || !Array.isArray(ids) || ids.length > 10 ||
      ids.some((id) => typeof id !== "string" || !id || id.length > 100 || id === existing?.id)) {
    throw new BadRequestException("Trường bổ sung hoặc liên kết đơn từ không hợp lệ.");
  }

  const fields = definitions.flatMap((field) => {
    const rawValue = Object.hasOwn(values, field.key) ? values[field.key] : "";
    if (typeof rawValue !== "string" || rawValue.length > 1000) throw new BadRequestException(`Giá trị của “${field.label}” không hợp lệ.`);
    const value = rawValue.trim();
    if (!value && field.required) throw new BadRequestException(`Hãy nhập “${field.label}”.`);
    if (value && !isValid(field, value)) throw new BadRequestException(`Giá trị của “${field.label}” không hợp lệ.`);
    return value ? [{ key: field.key, label: field.label, value }] : [];
  });
  const keys = new Set(definitions.map(({ key }) => key));
  const preserved = (previous?.fields ?? []).filter(({ key }) => !keys.has(key));
  const relatedRequestIds = [...new Set<string>(ids)];
  const added = relatedRequestIds.filter((id) => !previous?.relatedRequestIds.includes(id));
  if (added.length) {
    const count = await tx.request.count({ where: { id: { in: added }, requesterId: actorId } });
    if (count !== added.length) throw new BadRequestException("Chỉ liên kết được đơn từ của tài khoản đang tạo đơn.");
  }
  return fields.length || preserved.length || relatedRequestIds.length ? { fields: [...fields, ...preserved], relatedRequestIds } : undefined;
}
