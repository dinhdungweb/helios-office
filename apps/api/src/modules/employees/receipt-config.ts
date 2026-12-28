import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { receipts } from "./profile-import-fields";

type Db = Pick<Prisma.TransactionClient, "employeeReceipt" | "employeeReceiptPolicy">;
export const receiptKey = /^onboarding(Item|Date|File)([1-9]\d{0,9})$/;
export type ReceiptConfig = {
  items: { code: number; name: string; attachment: boolean; version: number }[];
  autoComplete: boolean;
};
export const defaultReceipts: ReceiptConfig = {
  items: receipts.map(([code, name]) => ({ code, name, attachment: code === 19 || code === 22, version: 1 })),
  autoComplete: true,
};
export async function receiptConfig(db: Db): Promise<ReceiptConfig> {
  const [items, policy] = await Promise.all([
    db.employeeReceipt.findMany({
      where: { active: true },
      select: { code: true, name: true, attachment: true, version: true },
      orderBy: { name: "asc" },
    }),
    db.employeeReceiptPolicy.findUniqueOrThrow({ where: { id: "default" } }),
  ]);
  return { items, autoComplete: policy.autoComplete };
}
export function receiptMappings(config: ReceiptConfig) {
  return config.items.flatMap(({ code, name, attachment }) => [
    { key: "onboardingItem" + code, label: "[Tiếp nhận] " + name },
    { key: "onboardingDate" + code, label: "[Ngày tiếp nhận] " + name },
    ...(attachment ? [{ key: "onboardingFile" + code, label: "[Đính kèm] " + name }] : []),
  ]);
}
export function validReceiptDate(value: unknown) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
// A status transition may fill the list. Toggling one box never changes the status.
export async function applyReceipts(
  db: Db & Pick<Prisma.TransactionClient, "$queryRaw">,
  profile: Record<string, unknown>,
  patch: Record<string, unknown>,
) {
  const keys = Object.keys(patch).filter((key) => receiptKey.test(key) || key === "onboardingStatus");
  if (
    Object.keys(patch).some(
      (key) => key.startsWith("onboarding") && key !== "onboardingStatus" && !receiptKey.test(key),
    )
  )
    throw new BadRequestException("Mã thủ tục không hợp lệ.");
  if (!keys.length) return;
  await db.$queryRaw`SELECT pg_advisory_xact_lock_shared(46281226)::text`;
  const config = await receiptConfig(db);
  if (
    "onboardingStatus" in patch &&
    patch.onboardingStatus !== "complete" &&
    patch.onboardingStatus !== "incomplete"
  )
    throw new BadRequestException("Chọn tình trạng hồ sơ.");
  for (const key of keys) {
    const match = receiptKey.exec(key);
    if (!match) continue;
    const item = config.items.find((x) => x.code === Number(match[2]));
    if (!item) throw new ConflictException("Thủ tục đã thay đổi. Tải lại hồ sơ.");
    if (match[1] === "File") throw new BadRequestException("Đính kèm tệp qua mục tiếp nhận của hồ sơ.");
    if (match[1] === "Item" && typeof patch[key] !== "boolean")
      throw new BadRequestException("Trạng thái thủ tục không hợp lệ.");
    if (match[1] === "Date" && patch[key] != null && !validReceiptDate(patch[key]))
      throw new BadRequestException("Ngày tiếp nhận không hợp lệ.");
  }
  for (const { code } of config.items) {
    const flag = "onboardingItem" + code,
      date = "onboardingDate" + code;
    if (config.autoComplete && patch.onboardingStatus === "complete" && !(flag in patch)) profile[flag] = true;
    if (patch[flag] === false) delete profile[date];
    if (profile[date] && profile[flag] !== true && profile[flag] !== "on" && date in patch)
      throw new BadRequestException("Đánh dấu đã nhận trước khi nhập ngày.");
  }
}
