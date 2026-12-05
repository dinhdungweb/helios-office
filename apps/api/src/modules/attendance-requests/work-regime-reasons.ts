import type { Prisma } from "@prisma/client";

export const WORK_REGIME_REASONS_KEY = "attendance.work_regime_reasons";

export type WorkRegimeReason = { code: string; label: string; late: number; early: number; total: number };

export async function getWorkRegimeReasons(db: Pick<Prisma.TransactionClient, "adminSetting">) {
  const row = await db.adminSetting.findUnique({ where: { key: WORK_REGIME_REASONS_KEY }, select: { payload: true } });
  return Array.isArray(row?.payload) ? row.payload as unknown as WorkRegimeReason[] : [];
}
