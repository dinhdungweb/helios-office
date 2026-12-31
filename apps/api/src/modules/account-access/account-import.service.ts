import { BadRequestException, HttpException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { AccountLifecycleStatus, type Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { KeycloakAdminService } from "../auth/keycloak-admin.service";
import { AccountAccessService } from "./account-access.service";
import type { ImportAccountsDto } from "./account-import.dto";
import { profileContact } from "./account-provisioning.utils";

type ImportedRow = { username: string; employee: string; errors: string[] };
type ImportRecord = { started: string; rows: ImportedRow[] };
type Person = { id: string; code: string; fullName: string; status: string; userAccountId: string | null; email: string | null };

const entityType = "AccountImport";
const action = "account.import";

// 1Office's rule for a password typed by the administrator.
export function isStrongPassword(value: string) {
  return value.length >= 8 && [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z\d]/].filter((kind) => kind.test(value)).length >= 3;
}

// AU-05: "Import" of the Chưa kích hoạt tab: activates many people with usernames from an Excel file.
@Injectable()
export class AccountImportService {
  private readonly logger = new Logger(AccountImportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountAccessService,
    private readonly keycloakAdmin: KeycloakAdminService,
    private readonly audit: AuditService
  ) {}

  async importRows(user: AuthenticatedUser, dto: ImportAccountsDto) {
    const account = user.account;
    if (!account) throw new BadRequestException("Tài khoản không hợp lệ.");
    if (!dto.randomPassword && !isStrongPassword(dto.password ?? "")) {
      throw new BadRequestException("Mật khẩu ít nhất 8 ký tự, có 3/4 loại: chữ thường, chữ hoa, số, ký tự đặc biệt.");
    }
    const group = await this.prisma.permissionGroup.findUnique({ where: { id: dto.permissionGroupId }, select: { status: true } });
    if (group?.status !== "active") throw new BadRequestException("Nhóm người dùng không tồn tại hoặc đã lưu trữ.");

    const started = new Date().toISOString();
    const people = await this.findPeople();
    const rows: ImportedRow[] = [];
    // One at a time: a later row must see the usernames and people taken by the rows above it.
    for (const { username: rawUsername, employee: rawEmployee } of dto.rows) {
      const username = rawUsername.trim();
      const employee = rawEmployee.trim();
      rows.push({ username, employee, errors: await this.activate(username, employee, people, dto, account.employeeId) });
    }

    const job = dto.job ?? randomUUID();
    // The password is never written to the log.
    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(), actorAccountId: account.id, actorId: account.employeeId, action, entityType, entityId: job,
        afterValue: { started, permissionGroupId: dto.permissionGroupId, sendInviteEmail: dto.sendInviteEmail, rows } satisfies Prisma.InputJsonObject
      }
    });
    return { job, success: rows.filter(({ errors }) => !errors.length).length, total: rows.length };
  }

  // Only the person who ran the import sees its result.
  async findImport(user: AuthenticatedUser, job: string) {
    const records = user.account ? await this.prisma.auditLog.findMany({
      where: { actorAccountId: user.account.id, entityType, action, entityId: job },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true, afterValue: true, actorAccount: { select: { displayName: true } } }
    }) : [];
    if (!records.length) throw new NotFoundException("Không tìm thấy lần import.");
    const parts = records.map(({ afterValue }) => afterValue as unknown as ImportRecord);
    const rows = parts.flatMap((part) => part.rows);
    return {
      job,
      started: parts[0].started,
      ended: records[records.length - 1].createdAt,
      name: records[0].actorAccount?.displayName ?? "",
      success: rows.filter(({ errors }) => !errors.length).length,
      total: rows.length,
      rows
    };
  }

  private async findPeople(): Promise<Person[]> {
    const employees = await this.prisma.employee.findMany({
      select: { id: true, code: true, fullName: true, status: true, userAccountId: true, workEmail: true, profileData: true }
    });
    return employees.map(({ workEmail, profileData, ...employee }) => ({ ...employee, email: profileContact({ workEmail, profileData }).email }));
  }

  // Returns every problem of the row, in 1Office's words; an empty list means the account was created.
  private async activate(username: string, identifier: string, people: Person[], dto: ImportAccountsDto, actorId: string | null | undefined) {
    const errors: string[] = [];
    if (!username) errors.push("Tên đăng nhập để trống");
    else if (!/^[a-z0-9.@]+$/i.test(username)) errors.push("Tên đăng nhập chứa ký tự không hợp lệ");
    else if (username.length < 3) errors.push("Tên đăng nhập phải lớn hơn 3 ký tự");

    const { person, error } = this.findPerson(identifier, people);
    if (error) errors.push(error);

    try {
      if (username && !errors.some((text) => text.startsWith("Tên đăng nhập"))) {
        const owner = await this.findOwner(username, people);
        if (owner !== null) errors.push(`Tên đăng nhập ${username} đã tồn tại${owner ? ` với nhân sự ${owner}` : ""}`);
      }
      if (errors.length || !person) return errors;

      const created = await this.accounts.createAccount({
        username,
        displayName: person.fullName,
        employeeId: person.id,
        permissionGroupId: dto.permissionGroupId,
        accountStatus: AccountLifecycleStatus.active,
        randomPassword: dto.randomPassword,
        initialPassword: dto.randomPassword ? undefined : dto.password,
        requirePasswordChange: true,
        sendInviteEmail: dto.sendInviteEmail
      }, actorId ?? undefined);
      person.userAccountId = created.id;
      return errors;
    } catch (cause) {
      // One bad row must not hide what already happened to the rows above it.
      if (cause instanceof HttpException && cause.getStatus() < 500) return [...errors, cause.message];
      this.logger.error(`Account import row failed: ${cause instanceof Error ? cause.message : "unknown error"}`);
      return [...errors, "Không kích hoạt được tài khoản, hãy thử lại"];
    }
  }

  private findPerson(identifier: string, people: Person[]): { person?: Person; error?: string } {
    const value = identifier.toLowerCase();
    const byCode = value ? people.filter(({ code }) => code.toLowerCase() === value) : [];
    const found = byCode.length ? byCode : people.filter(({ email, status }) => value && status !== "resigned" && email?.toLowerCase() === value);
    if (!found.length) return { error: "Không tồn tại nhân sự với email hoặc mã nhân sự" };
    const waiting = found.filter(({ userAccountId }) => !userAccountId);
    if (!waiting.length) return { error: "Nhân sự đã có tài khoản" };
    // Profiles may share an address; guessing would activate the wrong person.
    if (waiting.length > 1) return { error: "Có nhiều nhân sự cùng email này, hãy dùng mã nhân sự" };
    return { person: waiting[0] };
  }

  // null: free; otherwise the code of the employee holding the username, or "" when there is none.
  private async findOwner(username: string, people: Person[]) {
    const account = await this.prisma.userAccount.findFirst({
      where: { username: { equals: username, mode: "insensitive" } }, select: { id: true }
    });
    if (account) return people.find(({ userAccountId }) => userAccountId === account.id)?.code ?? "";
    return await this.keycloakAdmin.findUserIdByLogin(username) ? "" : null;
  }
}
