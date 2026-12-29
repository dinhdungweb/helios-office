import { resolveEffectivePermissionKeys } from "../account-access/account-access.utils";
import { MailResendDto, readResend, resendKey, ResendFilterDto, resendActivityWhere } from "./mail-resend";
import { earlierDeliveries, historyPage, historySearch } from "./mail-history-query";
import { mailHistoryTab } from "./mail-history-tabs";
import { slipDefaults } from "./payslip-defaults";
import { expiredMail, rememberMail, takeMail, retryQueuedMail } from "./mail-retry";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AuditService } from "../../common/audit/audit.service";
import { SettingsSecretService } from "../../common/settings-secret.service";
import { cleanTemplateEmail } from "./mail-template-html";
import { AuthenticatedUser } from "../auth/auth.types";
import { AdminSettingsService } from "./admin-settings.service";
import { CallbackDto, MailAccountDto, microsoft, providers, SendMailDto } from "./mail-settings.dto";
import { oauthEnabled, prepareSender, Sender, startOAuth, token, transport } from "./mail-transport";

export const manager = (u: AuthenticatedUser) =>
  u.account?.adminRole === "system_admin" ||
  Boolean(u.account?.effectivePermissionKeys.includes("system.accounts.manage"));
export const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
export const setting = (key: string, title: string, payload: unknown) => ({
  key,
  title,
  payload: json(payload),
  tier: "system" as const,
  category: "Email, SMS",
  summary: title,
  owner: "Admin",
  controls: [] as string[],
});
const key = "mail-senders";
const connectionErrors = new Set([
  "EDNS", "ENOTFOUND", "EAI_AGAIN", "ECONNECTION", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH",
]);
const reportableErrors = new Set([...connectionErrors, "EAUTH", "ETLS", "ETIMEDOUT", "ESOCKET", "EENVELOPE", "EMESSAGE"]);
function find(rows: Sender[], id: string) {
  const r = rows.find((row) => row.id === id);
  if (!r) throw new NotFoundException("Không tìm thấy tài khoản gửi.");
  return r;
}
export function publicRow(row: Sender, admin: boolean) {
  const { passwordSecret, refresh, system, basic, anonymous, username, host, port, security, grants } = row;
  const address = { id: row.id, fromName: row.fromName, fromEmail: row.fromEmail, provider: row.provider };
  if (!admin) return address;
  return {
    ...address,
    system,
    basic,
    anonymous,
    username,
    host,
    port,
    security,
    grants,
    ...(row.provider === "Helios Office" ? { username: "", host: "", port: 0 } : {}),
    passwordSet: Boolean(passwordSecret),
    connected: Boolean(refresh),
  };
}
@Injectable()
export class MailAccountsService {
  constructor(
    private db: PrismaService,
    private secrets: SettingsSecretService,
    private admin: AdminSettingsService,
    private audit: AuditService,
  ) {}
  private async rows(db: Prisma.TransactionClient = this.db) {
    const catalog = await db.adminSetting.findUnique({ where: { key } });
    if (catalog) return catalog.payload as unknown as Sender[];
    const legacy = (await db.adminSetting.findUnique({ where: { key: "smtp" } }))?.payload as unknown as
      | (Sender & { enabled: boolean; password?: string })
      | null;
    if (!legacy || (!legacy.enabled && !legacy.username && !legacy.passwordSecret && !legacy.password)) return [];
    const { host, port, security, fromName, fromEmail, username } = legacy;
    const provider =
      (Object.keys(providers) as Sender["provider"][]).find(
        (p) => p !== microsoft && providers[p][0] === host && providers[p][1] === port && providers[p][2] === security,
      ) || "Khác";
    return [
      {
        id: "legacy",
        host,
        port,
        security,
        fromName,
        fromEmail,
        username,
        provider,
        system: legacy.enabled,
        basic: false,
        anonymous: !username,
        grants: [],
        passwordSecret: legacy.passwordSecret ?? (legacy.password ? this.secrets.encrypt(legacy.password) : undefined),
      },
    ] as Sender[];
  }
  private async allowed(user: AuthenticatedUser, rows: Sender[]) {
    if (manager(user)) return rows;
    if (!user.account) throw new ForbiddenException();
    const account = await this.db.userAccount.findUniqueOrThrow({
      where: { id: user.account.id },
      select: { id: true, permissionGroupId: true, employee: { select: { departmentId: true, positionId: true } } },
    });
    const keys = [
      "user:" + account.id,
      ...(account.permissionGroupId ? ["group:" + account.permissionGroupId] : []),
      ...(account.employee?.departmentId ? ["dept:" + account.employee.departmentId] : []),
      ...(account.employee?.positionId ? ["position:" + account.employee.positionId] : []),
    ];
    return rows.filter((row) => row.grants.some((g) => keys.includes(g)));
  }
  private async options() {
    const [users, groups, depts, positions] = await Promise.all([
      this.db.userAccount.findMany({
        where: { accountStatus: "active" },
        select: { id: true, displayName: true, email: true, employee: { select: { code: true, title: true } } },
        orderBy: { displayName: "asc" },
      }),
      this.db.permissionGroup.findMany({ where: { archivedAt: null }, select: { id: true, name: true } }),
      this.db.department.findMany({ select: { id: true, name: true } }),
      this.db.jobPosition.findMany({ select: { id: true, name: true } }),
    ]);
    const kind = (type: string, items: { id: string; name: string }[]) =>
      items.map((i) => ({ id: type + ":" + i.id, name: i.name }));
    return [
      ...users.map((u) => ({
        id: "user:" + u.id,
        name: (u.employee?.code ? u.employee.code + " - " : "") + u.displayName,
        detail: u.employee?.title,
        email: u.email,
      })),
      ...kind("group", groups),
      ...kind("dept", depts),
      ...kind("position", positions),
    ];
  }
  async list(user: AuthenticatedUser) {
    const admin = manager(user),
      rows = await this.allowed(user, await this.rows());
    if (!admin && !rows.length) throw new ForbiddenException();
    return {
      admin,
      accounts: rows.map((row) => publicRow(row, admin)),
      options: admin ? await this.options() : [],
      providers,
      ...(admin ? { slipDefaults: Object.fromEntries(slipDefaults) } : {}),
      oauth: admin && oauthEnabled(),
      relay: (admin && process.env.MAIL_RELAY_FROM) || "",
    };
  }
  private async change(user: AuthenticatedUser, action: string, fn: (rows: Sender[]) => Promise<string> | string) {
    if (!manager(user)) throw new ForbiddenException();
    return this.db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(7918108)`;
        const rows = await this.rows(tx),
          previous = rows.find((r) => r.system);
        const id = await fn(rows);
        const chosen = rows.find((r) => r.system);
        await tx.adminSetting.upsert({
          where: { key },
          create: setting(key, "Tài khoản gửi", rows),
          update: { payload: json(rows) },
        });
        let warning: string | undefined;
        if (previous?.id !== chosen?.id || chosen?.id === id) warning = await this.admin.setSystemSender(tx, chosen);
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            entityId: id,
            entityType: "MailSender",
            action: "mail." + action,
            afterValue: { system: chosen?.id === id },
          },
        });
        return { id, warning };
      },
      { timeout: 30000 },
    );
  }
  async save(dto: MailAccountDto, user: AuthenticatedUser) {
    const valid = new Set((await this.options()).map((o) => o.id));
    return this.change(user, dto.id ? "edit" : "create", (rows) => {
      const old = dto.id ? find(rows, dto.id) : undefined;
      if (dto.grants.some((g) => !valid.has(g) && !old?.grants.includes(g)))
        throw new BadRequestException("Quyền sử dụng không hợp lệ.");
      const row = prepareSender(dto, old?.id ?? randomUUID(), old, this.secrets);
      if (row.system) for (const item of rows) item.system = false;
      if (old) rows[rows.indexOf(old)] = row;
      else rows.push(row);
      return row.id;
    });
  }
  remove(id: string, user: AuthenticatedUser) {
    return this.change(user, "delete", (rows) => {
      const row = find(rows, id);
      if (row.system) throw new ConflictException("Hãy chuyển hoặc bỏ chọn Email hệ thống trước khi xóa.");
      rows.splice(rows.indexOf(row), 1);
      return id;
    });
  }
  async start(id: string, user: AuthenticatedUser) {
    let url = "";
    await this.change(user, "connect", (rows) => {
      const row = find(rows, id);
      if (row.provider !== microsoft) throw new BadRequestException();
      url = startOAuth(row, user.account!.id, this.secrets);
      return id;
    });
    return { url };
  }
  finish(dto: CallbackDto, user: AuthenticatedUser) {
    return this.change(user, "connected", async (rows) => {
      const row = rows.find((r) => r.pending?.state === dto.state && r.provider === microsoft);
      if (!row?.pending || row.pending.actor !== user.account!.id || Date.now() > row.pending.expires)
        throw new ForbiddenException();
      const data = await token({
        grant_type: "authorization_code",
        code: dto.code,
        code_verifier: this.secrets.decrypt(row.pending.verifier),
      });
      if (!data.refresh_token) throw new BadRequestException("Microsoft chưa cấp quyền gửi.");
      row.refresh = this.secrets.encrypt(data.refresh_token);
      delete row.pending;
      return row.id;
    });
  }
  async verify(dto: MailAccountDto, user: AuthenticatedUser) {
    if (!manager(user)) throw new ForbiddenException();
    const old = dto.id ? find(await this.rows(), dto.id) : undefined;
    const row = prepareSender(dto, dto.id ?? "draft", old, this.secrets);
    let ok = false;
    try {
      await (await transport(row, this.secrets)).verify();
      ok = true;
    } catch {
      /* Provider replies may include addresses. */
    }
    await this.db.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        action: "mail.verify",
        entityType: "MailSender",
        entityId: row.id,
        afterValue: { ok },
      },
    });
    if (!ok) throw new BadRequestException("Không thể kết nối. Kiểm tra máy chủ, cổng và thông tin đăng nhập.");
    return { ok };
  }
  async resendSettings(filter: ResendFilterDto = {}) {
    const [config, logs] = await Promise.all([
      readResend(this.db),
      this.db.auditLog.findMany({
        where: resendActivityWhere(filter),
        select: { createdAt: true, beforeValue: true, afterValue: true, actorAccount: { select: { displayName: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);
    return {
      ...config,
      history: logs.map((log) => ({
        date: log.createdAt,
        by: log.actorAccount?.displayName || "Hệ thống",
        before: log.beforeValue,
        value: log.afterValue,
      })),
    };
  }
  async configureResend(dto: MailResendDto, user: AuthenticatedUser) {
    if (!manager(user)) throw new ForbiddenException();
    return this.db.$transaction(async (db) => {
      await db.$executeRaw`SELECT pg_advisory_xact_lock(7918127)`;
      const before = await readResend(db);
      // The four hidden controls are not submitted changes when switching off.
      const next = dto.enabled
        ? { ...dto, since: before.enabled ? before.since : Date.now() }
        : { ...before, enabled: false, since: 0 };
      await db.adminSetting.upsert({
        where: { key: resendKey },
        create: setting(resendKey, "Tự động gửi lại email lỗi", next),
        update: { payload: json(next) },
      });
      await db.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorAccountId: user.account?.id,
          entityType: "MailResendSettings",
          entityId: resendKey,
          action: "mail.resend.updated",
          beforeValue: json(before),
          afterValue: json(next),
        },
      });
      return next;
    });
  }
  async keywords() {
    const [fields, components] = await Promise.all([
      this.db.employeeField.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        select: { id: true, name: true },
      }),
      this.db.salaryComponent.findMany({
        where: { archivedAt: null, status: "active" },
        orderBy: { catalogNumber: "asc" },
        select: { kind: true, catalogNumber: true, name: true },
      }),
    ]);
    const pay = components.map((c) => [(c.kind === "allowance" ? "allow_" : "salary_") + c.catalogNumber, c.name]);
    return [
      ...fields.map((f) => ["cf" + f.id.replaceAll("-", ""), f.name]),
      ...pay,
      ...pay.map(([k, v]) => ["contract." + k, "Hợp đồng: " + v]),
    ];
  }
  async replayTest(
    logId: string,
    senderId: string,
    actorId: string | null,
    from: string,
    chain: { firstFailure: number; resends: number },
  ) {
    if (!actorId) throw expiredMail();
    const account = await this.db.userAccount.findUnique({
      where: { id: actorId },
      select: {
        id: true,
        adminRole: true,
        accountStatus: true,
        displayName: true,
        permissionGroup: { select: { status: true, permissions: true } },
        customPermissionsEnabled: true,
        customPermissions: true,
        customRevokedPermissions: true,
      },
    });
    if (!account || account.accountStatus !== "active") throw expiredMail();
    if (account.adminRole !== "system_admin") {
      // Re-evaluate the original sender's current grant before consuming the encrypted message.
      const catalog = await this.db.permissionDefinition.findMany({ select: { key: true } });
      const keys = resolveEffectivePermissionKeys(
        {
          accountStatus: account.accountStatus,
          permissionGroupStatus: account.permissionGroup?.status,
          groupPermissionKeys: account.permissionGroup?.permissions,
          customPermissionKeys: account.customPermissionsEnabled ? account.customPermissions : [],
          revokedPermissionKeys: account.customPermissionsEnabled ? account.customRevokedPermissions : [],
        },
        catalog.length ? catalog.map((p) => p.key) : ["system.accounts.manage"],
      );
      if (!keys.includes("system.accounts.manage")) throw expiredMail();
    }
    const sender = (await this.rows()).find((s) => s.id === senderId && s.fromEmail === from);
    if (!sender) throw expiredMail();
    const dto = await takeMail(logId, this.secrets);
    if (dto.id !== senderId) throw expiredMail();
    await this.deliverTest(dto, sender, account, true, chain);
  }
  async send(dto: SendMailDto, user: AuthenticatedUser) {
    const row = find(await this.allowed(user, await this.rows()), dto.id);
    return this.deliverTest(dto, row, user.account, manager(user));
  }
  private async deliverTest(
    dto: SendMailDto,
    row: Sender,
    account: { id: string; displayName: string } | null,
    canRetry: boolean,
    chain?: { firstFailure: number; resends: number },
  ) {
    const html = cleanTemplateEmail(dto.html),
      text = html.replace(/<[^>]+>/g, " ").trim();
    let ok = false,
      accepted = false;
    let smtpCode: string | undefined;
    try {
      const smtp = await transport(row, this.secrets);
      const result = await smtp.sendMail({
        from: { address: row.fromEmail, name: row.fromName },
        to: dto.to,
        cc: dto.cc,
        bcc: dto.bcc,
        subject: dto.subject,
        text,
        html: row.basic ? undefined : html,
      });
      accepted = result.accepted.length > 0;
      ok = accepted && !result.rejected.length;
    } catch (error) {
      // SMTP error messages may contain private addresses or credentials.
      const code = (error as { code?: unknown } | null)?.code;
      if (typeof code === "string" && reportableErrors.has(code)) smtpCode = code;
    }
    const connectionFailed = smtpCode && connectionErrors.has(smtpCode);
    const reason =
      accepted && !ok
        ? "Máy chủ chỉ nhận một phần địa chỉ. Không gửi lại để tránh trùng thư."
        : connectionFailed
          ? "Không kết nối được tới máy chủ gửi thư"
          : "Máy chủ không chấp nhận thư hoặc không thể kết nối";
    const logId = randomUUID();
    // No retry after partial acceptance. Retain encrypted failed test mail for the original manager only.
    const policy = !ok && !accepted && canRetry ? await readResend(this.db).catch(() => null) : null;
    const retryable =
      !ok && !accepted && canRetry && !!account?.id
        ? await rememberMail(
            logId,
            { ...dto, html },
            this.secrets,
            policy?.enabled ? Math.max(24, policy.hours) * 3600 : 86400,
          )
            .then(() => true)
            .catch(() => false)
        : false;
    await this.db.auditLog.create({
      data: {
        id: logId,
        ...this.audit.contextFields(),
        actorAccountId: account?.id,
        entityId: row.id,
        entityType: "MailDelivery",
        action: ok ? "mail.sent" : "mail.failed",
        afterValue: {
          from: row.fromEmail,
          fromName: row.fromName,
          accountType: "Hệ thống",
          to: dto.to.join(", "),
          subject: dto.subject,
          preview: text.slice(0, 200),
          retryable,
          ...chain,
          ...(smtpCode ? { smtpCode } : {}),
          reason: ok ? "" : reason,
          provider: row.provider,
          object: "Gửi thử",
          by: account?.displayName ?? "",
        },
      },
    });
    if (!ok && !chain)
      throw new BadRequestException(accepted ? reason : "Gửi bị lỗi. Kiểm tra kết nối và địa chỉ nhận.");
    return { ok };
  }
  async retry(id: string, user: AuthenticatedUser) {
    if (!manager(user) || !user.account?.id) throw new ForbiddenException();
    const row = await this.db.auditLog.findFirst({ where: { id, entityType: "MailDelivery", action: "mail.failed" } });
    const meta = row?.afterValue as Record<string, unknown> | undefined;
    if (!row || !meta?.retryable || Date.now() - row.createdAt.getTime() >= 86400000) throw expiredMail();
    const markConsumed = () =>
      this.db.auditLog.create({
        data: { ...this.audit.contextFields(), entityType: "MailRetry", entityId: id, action: "mail.retry" },
      });
    if (typeof meta.queueId === "string") {
      const system = (await this.rows()).find((a) => a.system);
      if (!system) throw new BadRequestException("Chưa cấu hình Email hệ thống.");
      await retryQueuedMail(
        { id: meta.queueId, time: Number(meta.queueTime), attempt: Number(meta.queueAttempt) },
        row.entityId,
      );
      await markConsumed();
    } else {
      if (row.actorAccountId !== user.account.id) throw new ForbiddenException();
      const sender = (await this.rows()).find((a) => a.id === row.entityId);
      if (!sender || sender.fromEmail !== meta.from) throw expiredMail();
      const dto = await takeMail(row.id, this.secrets);
      if (dto.id !== sender.id) throw expiredMail();
      await markConsumed();
      await this.send(dto, user);
    }

    return { queued: !!meta.queueId };
  }
  async history(page: number, filter: string, user: AuthenticatedUser, view?: string) {
    const search = historySearch(view);
    // A synchronous test replay writes its replacement before the automatic marker.
    // Retain both audit events but count only the latest attempt, before filtering/paging.
    // A queue retry only schedules a job, so it cannot prove a replacement was written.
    const custom = filter?.startsWith("tab-");
    if (custom && (!manager(user) || !user.account?.id)) throw new ForbiddenException();
    const replaced = await this.db.$queryRaw<{ id: string }[]>`
      SELECT d.id FROM "AuditLog" r
      JOIN "AuditLog" d ON d.id = r."entityId"
      WHERE r."entityType" = 'MailRetry' AND r.action = 'mail.resend.automatic'
        AND d."entityType" = 'MailDelivery' AND d.action = 'mail.failed'
        AND d."afterValue"->>'object' = 'Gửi thử' AND d."afterValue"->>'queueId' IS NULL`;
    const where = {
      ...search.where,
      entityType: "MailDelivery",
      ...(replaced.length ? { id: { notIn: replaced.map((r) => r.id) } } : {}),
    };
    let selection: Prisma.AuditLogWhereInput = {
      ...where,
      ...(["sent", "failed"].includes(filter) ? { action: "mail." + filter } : {}),
    };
    if (custom && user.account) {
      const pref = await this.db.userPreference.findUnique({
        where: { accountId_scope: { accountId: user.account.id, scope: "mail.tabs.mail_histories" } },
        select: { value: true },
      });
      selection = { ...where, AND: [search.where, mailHistoryTab(pref?.value, filter)] };
    }
    const [sent, failed, matched, logs] = await Promise.all([
      this.db.auditLog.count({ where: { ...where, action: "mail.sent" } }),
      this.db.auditLog.count({ where: { ...where, action: "mail.failed" } }),
      custom ? this.db.auditLog.count({ where: selection }) : undefined,
      historyPage(this.db, selection, page, search.sort, search.asc),
    ]);
    const previous = await earlierDeliveries(this.db, logs);
    const replayed = new Set(
      (
        await this.db.auditLog.findMany({
          where: { entityType: "MailRetry", entityId: { in: logs.map((l) => l.id) } },
          select: { entityId: true },
        })
      ).map((l) => l.entityId),
    );
    const stopped = logs.some((l) => l.action === "mail.failed")
      ? await this.db.auditLog.findMany({
          where: { entityType: "MailRetryStop", entityId: { in: logs.map((l) => l.id) } },
          select: { entityId: true, afterValue: true },
        })
      : [];
    const reasons = new Map((stopped || []).map((l) => [l.entityId, (l.afterValue as { reason?: string })?.reason]));
    return {
      sent,
      failed,
      matched,
      logs: logs.map((l) => {
        const fields = l.afterValue as Record<string, unknown> | null;
        const retryable =
          !!fields?.retryable &&
          l.action === "mail.failed" &&
          !replayed.has(l.id) &&
          Date.now() - l.createdAt.getTime() < 86400000 &&
          !!(fields.queueId || l.actorAccountId === user.account?.id);
        const afterValue = Object.fromEntries(
          Object.entries(fields || {}).filter(([key]) => !key.startsWith("queue") && key !== "retryable"),
        );
        if (reasons.has(l.id)) afterValue.stopReason = reasons.get(l.id);
        const attempts = previous.get(l.id);
        if (attempts?.length && attempts.length <= Number(fields?.resends)) afterValue.previous = attempts;
        return { id: l.id, createdAt: l.createdAt, action: l.action, afterValue, retryable };
      }),
    };
  }
}
