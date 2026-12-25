import { warningFields } from "./warning-fields";
import { cleanWarningEmail } from "../../common/html/warning-email";
import { ContractTemplatesService } from "./contract-templates.service";
import { keywords } from "./template-catalog";
import { expression, aliases, extraFields, salaryTag } from "./template-keywords";

import { Optional, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import type { ContractWarning, Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { companyDay } from "../approvals/engine/company-day";
import type { AuthenticatedUser } from "../auth/auth.types";
import { NotificationsService } from "../notifications/notifications.service";
import { CONTRACT_VIEW_KEYS } from "./contracts.service";
import {
  attributes,
  checkRule,
  isoDay,
  matchesRule,
  warningBody,
  warningPlainText,
  warningColumns,
  WarningDto,
  type WarningRow
} from "./contract-warning-rules";

function admin(user: AuthenticatedUser, action: "view" | "create" | "manage") {
  const has = (key: string) => user.account?.effectivePermissionKeys?.includes("permission.automation-alerts." + key);
  if (!user.account || (user.account.adminRole !== "system_admin" && !has("manage") && !has(action)))
    throw new ForbiddenException("Bạn không có quyền truy cập");
  return user.account;
}
type Snapshot = Record<string, number[]>;
const definition = (r: ContractWarning) => r.definition as unknown as WarningDto;
const json = (x: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(x));
const select = { id: true, name: true };
const orderBy = { title: "asc" } as const;

@Injectable()
export class ContractWarningsService {
  constructor(
    private readonly db: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly notices: NotificationsService,
    @Optional() private readonly templates?: ContractTemplatesService
  ) {}
  // The release pipeline accepts additive DDL only. Claim the one-time install
  // and create both list-only presets in one transaction, even with multiple workers.
  async installPresets() {
    await this.db.$transaction(async (tx) => {
      const marker = await tx.auditLog.createMany({
        data: [
          {
            id: "ct13-install-contract-warnings-v1",
            entityType: "ContractWarning",
            entityId: "ct13-presets",
            action: "contract.warning.install"
          }
        ],
        skipDuplicates: true
      });
      if (
        !marker.count ||
        (await tx.contractWarning.count()) ||
        (await tx.auditLog.count({ where: { entityType: "ContractWarning", action: "contract.warning.delete" } }))
      )
        return;
      const presets = [
        { id: "ct13-active", title: "Hợp đồng sắp hết hạn (Còn 3 ngày)", status: "active", color: "#ffb300" },
        { id: "ct13-expired", title: "Hợp đồng hết hiệu lực", status: "expired", color: "#b71c1c" }
      ];
      await tx.contractWarning.createMany({
        data: presets.map(({ id, title, status, color }) => {
          const all = [{ field: "status", op: "in", values: [status], offset: 0, unit: "day" }];
          if (status === "active") all.push({ field: "endDate", op: "lte", values: ["today"], offset: 3, unit: "day" });
          const channel = { recipients: [], body: "" };
          const dto: WarningDto = {
            title,
            description: "",
            from: "",
            until: "",
            settings: [{ groups: [{ all }], color, background: "", inApp: channel, email: channel }]
          };
          checkRule(dto);
          return { id, title, definition: json(dto), editor: "Helios" };
        })
      });
    });
  }

  async list(user: AuthenticatedUser) {
    const account = admin(user, "view");
    const canCopy =
      account.adminRole === "system_admin" ||
      account.effectivePermissionKeys.some((k) =>
        ["permission.automation-alerts.manage", "permission.automation-alerts.create"].includes(k)
      );
    return (await this.db.contractWarning.findMany({ orderBy: { updatedAt: "desc" } })).map((r) => ({
      ...definition(r),
      // Read-only lists show metadata, never the audience or message bodies.
      settings: canCopy ? definition(r).settings : [],
      id: r.id,
      version: r.updatedAt.toISOString(),
      editor: r.editor,
      scannedAt: r.scannedAt
    }));
  }
  async options(user: AuthenticatedUser) {
    const actor = admin(user, "create");
    const employeeWhere =
      actor.adminRole === "system_admin"
        ? {}
        : (await this.scopes.grantsFor(actor.id, CONTRACT_VIEW_KEYS)).length
          ? this.scopes.employeeWhere(await this.scopes.resolve(user, CONTRACT_VIEW_KEYS))
          : { id: actor.employeeId ?? "" };
    const [
      employeeId,
      departmentId,
      positionId,
      jobLevelId,
      jobTitleId,
      workplaceId,
      contractTypeId,
      accounts,
      groups
    ] = await Promise.all([
      this.db.employee.findMany({
        where: employeeWhere,
        select: { id: true, code: true, fullName: true },
        orderBy: { fullName: "asc" }
      }),
      this.db.department.findMany({ select }),
      this.db.jobPosition.findMany({ select }),
      this.db.jobLevel.findMany({ select }),
      this.db.jobTitle.findMany({ select }),
      this.db.workplace.findMany({ select }),
      this.db.contractType.findMany({ select }),
      this.db.userAccount.findMany({
        where: {
          accountStatus: "active",
          ...(actor.adminRole === "system_admin" ? {} : { employee: { is: employeeWhere } })
        },
        select: { id: true, displayName: true }
      }),
      this.db.permissionGroup.findMany({ select })
    ]);
    const tokens = await keywords(this.db);
    const parents = await this.db.contract.findMany({
      where: { employee: employeeWhere },
      select: { id: true, code: true },
      orderBy: { code: "asc" }
    });

    const keywordOptions = Object.entries({ ...tokens, ...warningFields })
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, name]) => ({ id, name }));
    return {
      renewedFromId: parents.map((p) => ({ id: p.id, name: p.code ?? p.id })),
      keywordOptions,
      employeeId: employeeId.map((e) => ({ id: e.id, name: e.fullName + " (" + e.code + ")" })),
      departmentId,
      positionId,
      jobLevelId,
      jobTitleId,
      workplaceId,
      contractTypeId,
      recipients: [
        ...accounts.map((a) => ({ id: "user:" + a.id, name: a.displayName })),
        ...groups.map((g) => ({ id: "group:" + g.id, name: "Nhóm " + g.name }))
      ]
    };
  }
  async change(user: AuthenticatedUser, id: string | null, dto?: WarningDto) {
    const actor = admin(user, id ? "manage" : "create");
    if (dto) {
      for (const setting of dto.settings) setting.email.body = cleanWarningEmail(setting.email.body);
      checkRule(dto);
      const known = Object.fromEntries(
        [
          ...Object.values(aliases),
          ...Object.keys(extraFields),
          "date_sign",
          "department_name",
          "name",
          ...Object.keys(warningFields)
        ].map((k) => [k, ""])
      );
      for (const setting of dto.settings)
        for (const { body } of [setting.inApp, setting.email]) {
          for (const match of body.matchAll(/\{(\w+\([^{}]*\))\}/g))
            expression(match[1].replaceAll("&#39;", "'").replaceAll("&quot;", '"'), known, {}, { warning: true });
        }
    }
    return this.db.$transaction(async (tx) => {
      const prior = id ? await tx.contractWarning.findUnique({ where: { id } }) : null;
      if (id && !prior) throw new NotFoundException("Không tìm thấy cảnh báo.");
      if (prior && dto && dto.version !== prior.updatedAt.toISOString())
        throw new ConflictException("Cảnh báo đã thay đổi. Hãy tải lại trang.");
      const data = dto
        ? {
            title: dto.title.trim(),
            editor: actor.displayName,
            definition: json({ ...dto, title: dto.title.trim(), version: undefined }),
            matches: {},
            scannedAt: null,
            deliveredOn: null
          }
        : null;
      const row = prior
        ? data
          ? await tx.contractWarning.update({ where: { id: prior.id, updatedAt: prior.updatedAt }, data })
          : await tx.contractWarning.delete({ where: { id: prior.id, updatedAt: prior.updatedAt } })
        : await tx.contractWarning.create({ data: data! });
      await tx.auditLog.create({
        data: {
          entityType: "ContractWarning",
          entityId: row.id,
          actorAccountId: actor.id,
          actorId: actor.employeeId,
          action: "contract.warning." + (!prior ? "create" : data ? "update" : "delete"),
          beforeValue: prior?.definition ?? undefined,
          afterValue: data?.definition
        }
      });
      return { id: row.id };
    });
  }
  private async requireViewer(user: AuthenticatedUser) {
    if (
      user.account?.adminRole !== "system_admin" &&
      (!user.account || !(await this.scopes.grantsFor(user.account.id, CONTRACT_VIEW_KEYS)).length)
    )
      throw new ForbiddenException();
  }
  async menu(user: AuthenticatedUser) {
    await this.requireViewer(user);
    return this.db.contractWarning.findMany({ select: { id: true, title: true }, orderBy });
  }
  async results(user: AuthenticatedUser) {
    await this.requireViewer(user);
    const scope = await this.scopes.resolve(user, CONTRACT_VIEW_KEYS);
    const rules = await this.db.contractWarning.findMany({ orderBy });
    const ids = [...new Set(rules.flatMap((r) => Object.keys(r.matches as Snapshot)))];
    const allowed = new Set(
      (ids.length
        ? await this.db.contract.findMany({
            where: { id: { in: ids }, ...this.scopes.viaEmployee(scope) },
            select: { id: true }
          })
        : []
      ).map((r) => r.id)
    );
    return rules.map((r) => ({
      id: r.id,
      title: r.title,
      matches: Object.entries(r.matches as Snapshot)
        .filter(([id]) => allowed.has(id))
        .map(([id, indexes]) => {
          const { color, background } = definition(r).settings[indexes[0]];
          return { id, color, background };
        })
    }));
  }

  private readonly logger = new Logger(ContractWarningsService.name);
  async scan(now = new Date()) {
    const today = isoDay(companyDay(now));
    const clock = new Date(now.getTime() + 7 * 3600000).toISOString().slice(11, 16);
    // Refresh intraday matches independently of the once-per-day delivery window.
    const midnight = new Date(today + "T00:00:00+07:00");
    const refreshBefore = new Date(now.getTime() - 60 * 60 * 1000);
    const rules = await this.db.contractWarning.findMany({
      where: {
        OR: [
          { scannedAt: null },
          { scannedAt: { lt: midnight } },
          { scannedAt: { lte: refreshBefore } },
          { deliveredOn: null }
        ]
      }
    });
    let rows: WarningRow[] | undefined;
    let fileCounts: Map<string | null, number> | undefined;
    let current: Map<string, string> | undefined;
    for (const rule of rules)
      try {
        const config = definition(rule);
        const needsScan = !rule.scannedAt || rule.scannedAt < midnight || rule.scannedAt <= refreshBefore;
        const messaging = config.settings.some((s) => s.email.recipients.length || s.inApp.recipients.length);
        const send =
          messaging &&
          clock >= (config.from || "00:00") &&
          clock <= (config.until || "23:59") &&
          rule.deliveredOn !== today;
        if (!needsScan && !send) continue;
        rows ??= await this.db.contract.findMany({ select: warningColumns });
        if (!current) {
          current = new Map();
          for (const row of [...rows].sort(
            (a, b) => a.startDate.valueOf() - b.startDate.valueOf() || a.createdAt.valueOf() - b.createdAt.valueOf()
          )) {
            if (attributes(row, today).status === "active") current.set(row.employeeId, row.id);
          }
        }
        if (
          !fileCounts &&
          config.settings.some((s) =>
            s.groups.some((g) =>
              g.all.some(
                (c) =>
                  c.field === "fileCount" ||
                  c.values.includes("fileCount") ||
                  c.formulas?.some((f) => f.terms.some((t) => t.value === "fileCount"))
              )
            )
          )
        ) {
          const counts = await this.db.storedFile.groupBy({
            by: ["ownerId"],
            where: { purpose: { in: ["contract_scan", "contract_generated"] }, status: "ready" },
            _count: { _all: true }
          });
          fileCounts = new Map(counts.map((x) => [x.ownerId, x._count._all]));
        }
        const matches: Snapshot = {};
        for (const row of rows) {
          const values = attributes(row, today);
          values.fileCount = String(fileCounts?.get(row.id) ?? 0);
          values.currentContract = current.get(row.employeeId) === row.id ? "yes" : "no";
          const indexes = config.settings.flatMap((s, i) => (matchesRule(s, values, today) ? [i] : []));
          if (indexes.length) matches[row.id] = indexes;
        }
        const where = { id: rule.id, updatedAt: rule.updatedAt };
        const saved = await this.db.contractWarning.updateMany({
          where,
          data: {
            matches,
            scannedAt: now,
            updatedAt: rule.updatedAt,
            deliveredOn: !messaging || rule.deliveredOn === today ? today : null
          }
        });
        if (saved.count && send) {
          await this.deliver(rule, rows, matches, today, clock, current);
          await this.db.contractWarning.updateMany({ where, data: { updatedAt: rule.updatedAt, deliveredOn: today } });
        }
      } catch (error) {
        this.logger.warn("Không quét được cảnh báo " + rule.id + " " + (error instanceof Error ? error.message : ""));
      }
  }
  private async deliver(
    rule: ContractWarning,
    rows: WarningRow[],
    matches: Snapshot,
    today: string,
    stamp: string,
    current: Map<string, string>
  ) {
    const recipients = await this.db.userAccount.findMany({
      where: { accountStatus: "active" },
      select: {
        id: true,
        adminRole: true,
        displayName: true,
        email: true,
        accountStatus: true,
        permissionGroupId: true,
        employee: { select: { id: true } }
      }
    });
    const config = definition(rule);
    for (const { employee, permissionGroupId, ...account } of recipients) {
      const targets = ["user:" + account.id, ...(permissionGroupId ? ["group:" + permissionGroupId] : [])];
      const jobs = [];
      for (const row of rows) {
        if (!matches[row.id]) continue;
        const keys = new Set(targets);
        if (employee && row.createdById === employee.id) keys.add("creator");
        if (employee && row.employee.department.headId === employee.id) keys.add("head");
        if (row.employee.userAccountId === account.id) keys.add("owner");
        if (row.employee.manager?.userAccountId === account.id) keys.add("manager");
        for (const channel of ["inApp", "email"] as const) {
          const index = matches[row.id].find((i) =>
            config.settings[i][channel].recipients.some((key) => keys.has(key))
          );
          if (index !== undefined) jobs.push({ row, channel, index });
        }
      }
      if (!jobs.length) continue;
      const viewer = {
        sub: account.id,
        roles: [],
        claims: {},
        account: { ...account, employeeId: employee?.id ?? null, effectivePermissionKeys: [] }
      };
      if (account.adminRole !== "system_admin" && !(await this.scopes.grantsFor(account.id, CONTRACT_VIEW_KEYS)).length)
        continue;
      const scope = await this.scopes.resolve(viewer, CONTRACT_VIEW_KEYS);
      if (!(await this.db.contractWarning.count({ where: { id: rule.id, updatedAt: rule.updatedAt } }))) return;
      for (const { row, channel, index } of jobs) {
        if (
          scope.level !== "company" &&
          !scope.departmentIds.includes(row.employee.departmentId) &&
          !scope.employeeIds.includes(row.employeeId)
        )
          continue;
        const template = config.settings[index][channel].body;
        const tags = [
          ...new Set(
            Array.from(template.matchAll(/\{([^{}<>]{1,220})\}/g), (m) => m[1]).flatMap(
              (tag) => tag.match(/[a-zA-Z_][\w.]*/g) ?? []
            )
          )
        ].filter(
          (k) =>
            ![
              "code",
              "name",
              "personnel_code",
              "personnel_name",
              "date_sign",
              "date_start",
              "date_finish",
              "department_name"
            ].includes(k)
        );
        const extra: Record<string, string> = {};
        const dynamic: Record<string, string> = {
          is_last_contract: current.get(row.employeeId) === row.id ? "Có" : "Không",
          DATE_NOW: today.split("-").reverse().join("/"),
          HOUR_NOW: stamp.slice(0, 2),
          MINUTE_NOW: stamp.slice(3, 5)
        };
        const detail = tags.filter(
          (k) =>
            !Object.hasOwn(dynamic, k) &&
            (Object.hasOwn(aliases, k) ||
              Object.hasOwn(extraFields, k) ||
              Object.hasOwn(warningFields, k) ||
              /^(?:allow|salary)_\d+$/.test(k))
        );
        if (detail.length && this.templates) {
          try {
            Object.assign(extra, await this.templates.warningValues(viewer, row.id, detail, today));
          } catch (error) {
            if (error instanceof NotFoundException || error instanceof ForbiddenException) continue;
            throw error;
          }
        }
        for (const tag of tags) {
          if (Object.hasOwn(dynamic, tag)) extra[tag] = dynamic[tag];
          if (salaryTag(tag) && !Object.hasOwn(extra, tag)) extra[tag] = "";
        }
        const richBody = channel === "email" ? cleanWarningEmail(warningBody(template, row, true, extra)) : undefined;
        await this.notices.notify(
          {
            event: "contract.expiring",
            channel,
            title: rule.title,
            recipients: { accountIds: [account.id] },
            richBody,
            body: richBody ? warningPlainText(richBody) : warningBody(template, row, false, extra),
            link: "/apps/personnel-contract-contract/view?ID=" + encodeURIComponent(row.id),
            data: { contractId: row.id, warningId: rule.id }
          },
          { jobId: ["ct13", rule.id, row.id, today, channel, account.id].join("-") }
        );
      }
    }
  }
}
