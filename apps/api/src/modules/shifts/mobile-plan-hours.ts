import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { PlanConfig } from "./assignment-plan";

type ShiftHours = { id: string; startMinute: number; endMinute: number };
const tokenPrefix = "@mobile:";
const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

export function mobilePlanHours(ids: string[], kind: PlanConfig["kind"]) {
  const templates = new Map<string, ShiftHours>();
  for (const token of ids) {
    if (!token.startsWith(tokenPrefix)) continue;
    const match = /^@mobile:(\d{1,4})-(\d{1,4})$/.exec(token);
    const startMinute = Number(match?.[1]);
    const endMinute = Number(match?.[2]);
    if (kind !== "mobile" || !match || startMinute > 1439 || endMinute > 1439 || startMinute === endMinute) {
      throw new BadRequestException("Giờ ca lưu động phải có giờ bắt đầu và kết thúc khác nhau, từ 00:00 đến 23:59.");
    }
    if (token !== `${tokenPrefix}${startMinute}-${endMinute}`) throw new BadRequestException("Mã giờ ca lưu động không hợp lệ.");
    templates.set(token, { id: `mobile-hours:${startMinute}-${endMinute}`, startMinute, endMinute });
  }
  if (templates.size > 100) throw new BadRequestException("Mỗi phiếu được dùng tối đa 100 khung giờ lưu động khác nhau.");
  return templates;
}

export async function saveMobilePlanHours(tx: Prisma.TransactionClient, config: PlanConfig, templates: Map<string, ShiftHours>, audit: Prisma.AuditLogUncheckedCreateInput) {
  if (!templates.size) return;
  for (const { id, startMinute, endMinute } of templates.values()) {
    const code = `LD-GIO-${clock(startMinute).replace(":", "")}-${clock(endMinute).replace(":", "")}`;
    const name = `Lưu động ${clock(startMinute)}–${clock(endMinute)}`;
    const duration = (endMinute - startMinute + 1440) % 1440;
    const current = await tx.shift.findUnique({ where: { id } });
    if (current) {
      if (current.status !== "active" || current.type !== "fixed" || current.startMinute !== startMinute || current.endMinute !== endMinute) {
        throw new BadRequestException(`Ca ${code} đã được thay đổi hoặc lưu trữ. Hãy dùng mã ca đang hoạt động.`);
      }
      continue;
    }
    const existingCode = await tx.shift.findUnique({ where: { code }, select: { id: true } });
    if (existingCode) throw new BadRequestException(`Mã ${code} đang được sử dụng. Hãy nhập mã ca tương ứng trong Excel.`);
    await tx.shift.create({ data: { id, code, name, startMinute, endMinute, workUnits: Math.round(duration / 480 * 100) / 100 } });
    await tx.auditLog.create({ data: { ...audit, action: "shift.create_from_mobile_plan", entityType: "Shift", entityId: id,
      afterValue: { code, startMinute, endMinute } } });
  }
  for (const row of config.rows) {
    for (const [date, values] of Object.entries(row.slots)) row.slots[date] = values.map((id) => templates.get(id)?.id ?? id);
  }
}
