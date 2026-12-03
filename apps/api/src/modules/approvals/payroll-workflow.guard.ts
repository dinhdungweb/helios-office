import { BadRequestException, type CanActivate, type ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { RequestWithUser } from "../auth/auth.types";
import { TwoFactorGateService } from "../auth/two-factor-gate.service";

@Injectable()
export class PayrollWorkflowGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService, private readonly twoFactor: TwoFactorGateService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<RequestWithUser & { params?: { id?: string }; body?: { objectType?: unknown } }>();
    const id = request.params?.id;
    const stored = id ? await this.prisma.approvalWorkflowDefinition.findUnique({ where: { id }, select: { objectType: true } }) : null;
    const requested = request.body?.objectType;
    if (stored?.objectType !== "payroll_cycle" && requested !== "payroll_cycle") return true;
    if (request.user?.account?.adminRole !== "system_admin") throw new ForbiddenException("Cần quyền quản trị hệ thống để cấu hình duyệt bảng lương.");
    await this.twoFactor.check(request.user, { stepUp: "payroll", allowPending: false });
    if (stored && typeof requested === "string" && requested !== stored.objectType) {
      throw new BadRequestException("Không đổi đối tượng của quy trình bảng lương. Tạo quy trình mới để dùng đối tượng khác.");
    }
    return true;
  }
}
