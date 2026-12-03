import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { createHash, timingSafeEqual } from "node:crypto";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";

export const payrollIntegrationKey = "payroll.api-key";
export const payrollIntegrationDigest = (value: string) => createHash("sha256").update(value).digest();

type IntegrationKey = { digest: string; ownerId: string; createdAt: string };

export async function getIntegrationKey(prisma: Pick<Prisma.TransactionClient, "adminSetting">) {
  const row = await prisma.adminSetting.findUnique({ where: { key: payrollIntegrationKey }, select: { payload: true } });
  const value = row?.payload as IntegrationKey | null | undefined;
  return value && typeof value.digest === "string" && /^[a-f0-9]{64}$/.test(value.digest) ? value : null;
}

@Injectable()
export class PayrollIntegrationGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<{ headers: Record<string, unknown>; user?: AuthenticatedUser }>();
    const token = request.headers["x-payroll-api-key"];
    if (typeof token !== "string" || !/^hp_[A-Za-z0-9_-]{43}$/.test(token)) throw new UnauthorizedException("Mã bảo mật API không hợp lệ.");
    const stored = await getIntegrationKey(this.prisma);
    if (!stored || !timingSafeEqual(payrollIntegrationDigest(token), Buffer.from(stored.digest, "hex"))) throw new UnauthorizedException("Mã bảo mật API không hợp lệ.");
    const owner = await this.prisma.userAccount.findFirst({ where: { id: stored.ownerId, accountStatus: "active", adminRole: "system_admin" },
      select: { id: true, email: true, displayName: true, accountStatus: true, adminRole: true, employee: { select: { id: true } } } });
    if (!owner) throw new UnauthorizedException("Mã bảo mật API không còn hiệu lực.");
    const { employee, ...account } = owner;
    request.user = { sub: account.id, claims: {}, roles: [], account: { ...account, employeeId: employee?.id ?? null, effectivePermissionKeys: ["permission.payroll.manage"] } };
    return true;
  }
}
