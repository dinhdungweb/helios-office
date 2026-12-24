import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import type { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EmployeeRecordsService } from "../employee-records/employee-records.service";
import { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import { RequestsService } from "../requests/requests.service";
import { EmployeesService } from "./employees.service";
import { type ProfileChangeDto, UpdateMyContactDto } from "./my-profile.dto";

export function ownEmployeeId(user: AuthenticatedUser) {
  if (!user.account?.employeeId) throw new ForbiddenException("Tài khoản chưa gắn hồ sơ nhân sự.");
  return user.account.employeeId;
}

export function profileObject(value: Prisma.JsonValue | null): Prisma.JsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

export async function lockEmployee(tx: Prisma.TransactionClient, employeeId: string) {
  await tx.$queryRaw`SELECT id FROM "Employee" WHERE id = ${employeeId} FOR UPDATE`;
  return tx.employee.findUniqueOrThrow({ where: { id: employeeId } });
}

@Injectable()
export class MyProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly employees: EmployeesService,
    private readonly records: EmployeeRecordsService,
    private readonly salary: SalaryProfilesService,
    private readonly requests: RequestsService
  ) {}

  async get(user: AuthenticatedUser) {
    const id = ownEmployeeId(user);
    const where = { status: "active" as const };
    const select = { id: true, name: true };
    const orderBy = { name: "asc" as const };
    const [row, records, salary, departments, positions, jobTitles] = await Promise.all([
      this.employees.findOne(id), this.records.records(user, id), this.salary.list(user, id),
      this.prisma.department.findMany({ where, select, orderBy }),
      this.prisma.jobPosition.findMany({ where, select, orderBy }),
      this.prisma.jobTitle.findMany({ where, select, orderBy })
    ]);
    // Resolve only the employee's selected level, including historical levels.
    const profile = row.profileData;
    const rankId = profile && typeof profile === "object" && !Array.isArray(profile) ? profile.contractRankId : null;
    const jobLevels = typeof rankId === "string" && rankId
      ? await this.prisma.jobLevel.findMany({ where: { id: rankId }, select }) : [];
    // Directory serialization includes joined rows for the HR view. Only expose the self
    // profile projection here, particularly for the manager and linked account.
    const employee = {
      id: row.id, code: row.code, name: row.name, fullName: row.fullName, title: row.title,
      status: row.status, startDate: row.startDate, officialStartDate: row.officialStartDate,
      endDate: row.endDate, employeeType: row.employeeType, avatarUrl: row.avatarUrl,
      departmentId: row.departmentId, department: row.department, departmentCode: row.departmentCode,
      positionId: row.positionId, positionName: row.positionName, jobTitleId: row.jobTitleId,
      jobTitleName: row.jobTitleName, managerName: row.managerName, managerCode: row.managerCode,
      accountUsername: row.accountUsername, accountEmail: row.accountEmail, accountDisplayName: row.accountDisplayName,
      profileData: row.profileData, documents: row.documents, contracts: row.contracts
    };
    return { employee, records, salary, options: { departments, positions, jobTitles, jobLevels } };
  }

  async contact(user: AuthenticatedUser, body: unknown) {
    const id = ownEmployeeId(user);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new BadRequestException("Thông tin liên hệ không hợp lệ.");
    const dto = plainToInstance(UpdateMyContactDto, body);
    if ((await validate(dto, { whitelist: true, forbidNonWhitelisted: true })).length) {
      throw new BadRequestException("Chỉ được sửa điện thoại, email cá nhân và chỗ ở hiện nay. Hãy kiểm tra lại các giá trị đã nhập.");
    }
    const fields = ["phone", "personalEmail", "currentAddress"] as const;
    const provided = fields.filter((field) => dto[field] !== undefined);
    if (!provided.length) throw new BadRequestException("Hãy nhập thông tin liên hệ cần cập nhật.");
    await this.prisma.$transaction(async (tx) => {
      const employee = await lockEmployee(tx, id);
      const profile = profileObject(employee.profileData);
      const changed = provided.filter((field) => (profile[field] ?? null) !== (dto[field] || null));
      if (!changed.length) return;
      const values = Object.fromEntries(changed.map((field) => [field, dto[field] || null]));
      await tx.employee.update({ where: { id }, data: { profileData: { ...profile, ...values } as Prisma.InputJsonObject } });
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: id, entityType: "Employee", entityId: id,
        action: "employee.contact.update", afterValue: { fields: changed }
      } });
    });
    return { id };
  }

  request(user: AuthenticatedUser, dto: ProfileChangeDto) {
    ownEmployeeId(user);
    return this.requests.create(user, { type: "profile_change", payload: { ...dto }, submit: true }, { internal: true });
  }
}
