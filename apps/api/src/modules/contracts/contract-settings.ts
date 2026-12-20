import type { Prisma } from "@prisma/client";
import { ConflictException } from "@nestjs/common";

export const contractPolicyId = "labor-contract";
export const defaultContractSettings = {
  pattern: "", counter: 0, allowCodeEdit: true, requireApproval: false,
  allowSalaryView: false, excludeExpiredSalary: false, updatedAt: null
};

export async function readContractSettings(tx: Prisma.TransactionClient) {
  // No policy exists until the administrator saves settings for the first time.
  const row = await tx.contractPolicy?.findUnique({
    where: { id: contractPolicyId },
    select: { pattern: true, counter: true, allowCodeEdit: true, requireApproval: true,
      allowSalaryView: true, excludeExpiredSalary: true, updatedAt: true }
  });
  return row ?? defaultContractSettings;
}

export async function lockContractSettings(tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext('contracts.policy'))`;
  return readContractSettings(tx);
}

export async function directContractPolicy(tx: Prisma.TransactionClient) {
  const settings = await lockContractSettings(tx);
  if (settings.requireApproval) {
    throw new ConflictException("Hợp đồng cần phê duyệt. Hãy trình duyệt từ trang Hợp đồng lao động.");
  }
  return settings;
}
