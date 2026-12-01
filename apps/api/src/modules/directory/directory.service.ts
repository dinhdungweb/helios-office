import { ForbiddenException, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { pageArgs, paginated } from "../../common/pagination/list-query";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { DirectoryQueryDto } from "./directory.dto";

const orderBy: Prisma.EmployeeOrderByWithRelationInput[] = [{ fullName: "asc" }, { id: "asc" }];
const identity = { id: true, code: true, fullName: true } as const;

function directoryWhere({ q, onlyActiveAccounts = false, excludeId }: {
  q?: string;
  onlyActiveAccounts?: boolean;
  excludeId?: string;
}): Prisma.EmployeeWhereInput {
  const text = q?.trim();
  const contains = text ? { contains: text.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const } : undefined;
  return {
    id: excludeId ? { not: excludeId } : undefined,
    status: { in: ["active", "onboarding", "offboarding"] },
    userAccount: onlyActiveAccounts ? { accountStatus: "active" } : undefined,
    OR: contains ? [
      { fullName: contains },
      { code: contains },
      ...(onlyActiveAccounts ? [] : [{ title: contains }, { department: { name: contains } }])
    ] : undefined
  };
}

// Used by both the directory endpoint and the legacy picker routes.
export function directoryParticipants(prisma: PrismaService, user: AuthenticatedUser) {
  const excludeId = user.account?.employeeId;
  if (!excludeId) throw new ForbiddenException("Tài khoản chưa gắn hồ sơ nhân sự nên chưa dùng được đơn từ.");

  return prisma.employee.findMany({
    where: directoryWhere({ onlyActiveAccounts: true, excludeId }),
    select: identity,
    orderBy
  });
}

export function directoryDelegates(prisma: PrismaService, q?: string) {
  return prisma.employee.findMany({
    where: directoryWhere({ q, onlyActiveAccounts: true }),
    select: { ...identity, title: true, department: { select: { id: true, name: true } } },
    orderBy,
    take: 20
  });
}

@Injectable()
export class DirectoryService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthenticatedUser, query: DirectoryQueryDto) {
    if (query.purpose === "participants") return directoryParticipants(this.prisma, user);
    if (query.purpose === "delegation") return directoryDelegates(this.prisma, query.q);

    const where = directoryWhere({ q: query.q });
    const { skip, take } = pageArgs(query);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.employee.findMany({
        where, orderBy, skip, take,
        select: {
          ...identity, title: true, avatarUrl: true, workEmail: true, workPhone: true,
          department: { select: { name: true } }
        }
      }),
      this.prisma.employee.count({ where })
    ], { isolationLevel: "RepeatableRead" });

    return paginated(items, total, query);
  }
}
