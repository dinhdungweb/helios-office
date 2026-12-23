import { BadRequestException, ConflictException, ForbiddenException, Injectable, OnModuleInit } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { isDeepStrictEqual } from "node:util";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { holdsAny, ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type {
  ImportHandler,
  MappingOptions,
  SheetRow,
  TransferContext,
  RowIssue
} from "../../common/import-export/import-export.types";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { SALARY_MANAGE_PERMISSIONS } from "../salary-profiles/salary-profiles.service";
import { CONTRACT_MANAGE_KEYS, ContractsService } from "./contracts.service";
import { CreateContractDto } from "./contracts.dto";
import { readContractSettings } from "./contract-settings";
import { contractTransferAccess, lockContractEmployees } from "./contract-transfer-access";
import { rangesOverlap, suggestEndDate } from "./contract-rules";
import {
  recordFields,
  salaryFields,
  recordTemplate,
  parsePeriod,
  iso,
  lower,
  readCells,
  resolveValue,
  type Issue,
  type Values,
  type Period
} from "./contract-sheet";

export const RECORDS = "contract-records",
  SALARIES = "contract-salaries";
type Data = {
  cells: Values;
  employeeId: string;
  name: string;
  dto?: CreateContractDto;
  contractId?: string;
  period?: Period;
  version?: string;
};
type Sealed = { sealed: string };
type Entry = { row: number; data: Sealed };
type Input = { row: number; cells: Values };
type Options = MappingOptions & { replace: boolean; salaryScope?: TransferContext["scope"]; labels: Values };
const aad = (ctx: TransferContext, row: number) => ({
  table: "ImportJob",
  column: ctx.jobId + "/" + ctx.accountId + "/" + row + "/contract"
});
const modes: Values = {
  "toàn thời gian": "fulltime",
  "bán thời gian": "parttime",
  "cộng tác viên": "collaborator",
  "chuyên gia": "expert",
  "theo ca": "shift",
  "khoán sản phẩm": "product",
  "khoán công việc": "task",
  "làm việc từ xa": "remote",
  "kết hợp": "hybrid"
};
const payKey = (key: string) => key === "salary" || key === "allowance";
const hasPay = (user: AuthenticatedUser) => holdsAny(user, SALARY_MANAGE_PERMISSIONS);
const components = (db: Prisma.TransactionClient) =>
  db.salaryComponent.findMany({
    where: { status: "active" },
    select: { id: true, name: true, code: true, kind: true },
    orderBy: [{ kind: "desc" }, { catalogNumber: "asc" }]
  });

@Injectable()
export class ContractSheetImports implements OnModuleInit {
  constructor(
    private readonly db: PrismaService,
    private readonly registry: ImportExportRegistry,
    private readonly scopes: DataScopeService,
    private readonly pii: PiiCipherService,
    private readonly contracts: ContractsService
  ) {}
  onModuleInit() {
    for (const salary of [false, true]) this.registry.registerImport(this.handler(salary));
  }
  async fields(user: AuthenticatedUser, salary: boolean) {
    if (!holdsAny(user, CONTRACT_MANAGE_KEYS) || (salary && !hasPay(user))) throw new ForbiddenException();
    if (!salary) return recordFields.filter((f) => !payKey(f.key) || hasPay(user));
    return [
      ...salaryFields,
      ...(await components(this.db)).map((c) => ({ key: "component:" + c.id, label: c.name, required: false }))
    ];
  }
  handler(salary: boolean): ImportHandler<Sealed> {
    return {
      type: salary ? SALARIES : RECORDS,
      title: salary ? "Import lương, phụ cấp hợp đồng" : "Import hợp đồng lao động",
      permissionKeys: CONTRACT_MANAGE_KEYS,
      visibleFor: (user) => !salary || hasPay(user),
      columns: [],
      mappingFields: [],
      retainRowsOnCommit: true,
      mappingFieldsFor: (user) => this.fields(user, salary),
      ...(!salary ? { templateFile: async (user: AuthenticatedUser) => recordTemplate(await this.fields(user, false)) } : {}),
      prepareOptions: async (raw, user, mapping) => {
        if (!mapping) throw new BadRequestException();
        const fields = await this.fields(user, salary);
        const pay = salary || mapping.mapping.some((m) => payKey(m.field));
        if (salary && !mapping.mapping.some((m) => m.field.startsWith("component:")))
          throw new BadRequestException("Thiếu cột lương hoặc phụ cấp.");
        if (pay && !hasPay(user)) throw new ForbiddenException();
        const replace = (raw as { replace?: boolean })?.replace === true;
        if (replace && !salary) throw new BadRequestException();
        const labels = Object.fromEntries(mapping.mapping.map((m) => [m.field, fields.find((f) => f.key === m.field)!.label]));
        return {
          ...mapping,
          labels,
          replace,
          ...(pay ? { salaryScope: await this.scopes.resolve(user, SALARY_MANAGE_PERMISSIONS) } : {})
        };
      },
      validate: async (rows: SheetRow[], ctx) => {
        const scope = await this.scope(ctx, salary);
        const checked = await this.check(
          this.db,
          rows.map((r) => ({ row: r.row, cells: readCells(r) })),
          ctx,
          salary,
          scope
        );
        return checked.map(({ row, data, errors }) => {
          const sealed = this.pii.encrypt(JSON.stringify(data), aad(ctx, row));
          return errors.length
            ? { row, errors: errors.map((issue, i) => (i === 0 ? { ...issue, sealed } : issue)) }
            : { row, data: { sealed } };
        });
      },
      previewRows: async (rows, ctx) =>
        (await this.open(rows, ctx, salary)).map(({ row, data }) => ({ row, data: { ...data.cells, _name: data.name } })),
      commit: async (rows, ctx) => {
        const scope = await this.scope(ctx, salary);
        const entries = this.decode(rows, ctx);
        return this.db.$transaction(
          async (tx) => {
            await lockContractEmployees(tx, [...new Set(entries.map((e) => e.data.employeeId))]);
            const checked = await this.check(
              tx,
              entries.map(({ row, data }) => ({ row, cells: data.cells })),
              ctx,
              salary,
              scope
            );
            if (
              !checked.length ||
              checked.some((r, i) => r.errors.length || !isDeepStrictEqual(JSON.parse(JSON.stringify(r.data)), entries[i].data))
            )
              throw new ConflictException("Dữ liệu, kỳ lương hoặc phạm vi quyền đã thay đổi. Hãy nhập lại file.");
            const groups = new Map<string, { employeeId: string; periods: Period[] }>();
            for (const { data } of checked) {
              if (data.dto) await this.contracts.insertImported(tx, data.dto, scope.actor);
              else if (data.contractId && data.period) {
                const group = groups.get(data.contractId) ?? { employeeId: data.employeeId, periods: [] as Period[] };
                group.periods.push(data.period);
                groups.set(data.contractId, group);
              } else throw new ConflictException();
            }
            for (const [id, group] of groups)
              await this.contracts.importSalaryPeriods(
                tx,
                id,
                group.employeeId,
                group.periods,
                ctx.options?.replace === true,
                scope.actor
              );
            return { created: checked.length, updated: 0 };
          },
          { timeout: 120000 }
        );
      }
    };
  }
  private async scope(ctx: TransferContext, salary: boolean) {
    const access = await contractTransferAccess(this.db, this.scopes, ctx, CONTRACT_MANAGE_KEYS);
    const opts = ctx.options as Options | undefined;
    if (!opts?.salaryScope) {
      if (salary || opts?.mapping.some((m) => payKey(m.field))) throw new ForbiddenException();
      return access;
    }
    const pay = await contractTransferAccess(
      this.db,
      this.scopes,
      { ...ctx, scope: opts.salaryScope },
      SALARY_MANAGE_PERMISSIONS
    );
    access.employeeWhere.AND.push(pay.employeeWhere);
    return access;
  }
  private decode(entries: Entry[], ctx: TransferContext) {
    return entries.map(({ row, data }) => ({ row, data: JSON.parse(this.pii.decrypt(data.sealed, aad(ctx, row))) as Data }));
  }
  async open(entries: Entry[], ctx: TransferContext, salary: boolean) {
    const { employeeWhere } = await this.scope(ctx, salary);
    const decoded = this.decode(entries, ctx);
    const ids = [...new Set(decoded.map((d) => d.data.employeeId).filter(Boolean))];
    if (ids.length && (await this.db.employee.count({ where: { AND: [employeeWhere, { id: { in: ids } }] } })) !== ids.length)
      throw new ForbiddenException();
    return decoded;
  }
  async report(entries: Entry[], issues: (RowIssue & { sealed?: string })[], ctx: TransferContext, salary: boolean) {
    const all = [...entries, ...issues.flatMap(({ row, sealed }) => (sealed ? [{ row, data: { sealed } }] : []))];
    const rows = await this.open(all, ctx, salary);
    const errors = new Map<number, Issue[]>();
    for (const { column, message, row } of issues) {
      const items = errors.get(row) ?? [];
      items.push({ column: column ?? "", message });
      errors.set(row, items);
      if (!all.length && !rows.length) rows.push({ row, data: { employeeId: "", name: "", cells: {} } });
    }
    return rows
      .sort((a, b) => a.row - b.row)
      .map(({ row, data }) => ({ row, cells: data.cells, name: data.name, issues: errors.get(row) ?? [] }));
  }
  private async check(
    db: Prisma.TransactionClient,
    inputs: Input[],
    ctx: TransferContext,
    salary: boolean,
    access: Awaited<ReturnType<typeof contractTransferAccess>>
  ) {
    const opts = ctx.options as Options;
    const codes = (key: string) => ({
      in: [...new Set(inputs.map((r) => r.cells[key]).filter(Boolean))],
      mode: "insensitive" as const
    });
    const active = { where: { status: "active" as const }, select: { id: true, name: true, code: true } };
    const [policy, pay, employees, contracts, types, depts, positions, titles, levels, places] = await Promise.all([
      readContractSettings(db),
      opts.salaryScope ? components(db) : [],
      salary
        ? []
        : db.employee.findMany({
            where: { AND: [access.employeeWhere, { OR: [{ code: codes("employeeCode") }, { code: codes("signerId") }] }] },
            select: { id: true, code: true, fullName: true }
          }),
      salary
        ? db.contract.findMany({
            where: { code: codes("code"), employee: access.employeeWhere },
            select: {
              id: true,
              code: true,
              employeeId: true,
              status: true,
              updatedAt: true,
              startDate: true,
              endDate: true,
              employee: { select: { fullName: true } }
            }
          })
        : [],
      salary ? [] : db.contractType.findMany({ ...active, select: { ...active.select, durationMonths: true } }),
      salary ? [] : db.department.findMany({ select: active.select }),
      salary ? [] : db.jobPosition.findMany(active),
      salary ? [] : db.jobTitle.findMany(active),
      salary ? [] : db.jobLevel.findMany({ ...active, select: { id: true, name: true } }),
      salary ? [] : db.workplace.findMany({ ...active, select: { id: true, name: true } })
    ]);
    const taken =
      !salary && policy.allowCodeEdit
        ? new Set(
            (await db.contract.findMany({ where: { code: codes("code") }, select: { code: true } })).map((r) =>
              lower(r.code ?? "")
            )
          )
        : new Set<string>();
    const profiles = opts.salaryScope
      ? await db.salaryProfile.findMany({
          where: { employeeId: { in: [...employees.map((e) => e.id), ...contracts.map((c) => c.employeeId)] } },
          select: { id: true, employeeId: true, effectiveFrom: true, effectiveTo: true, sourceType: true, sourceId: true },
          orderBy: { id: "asc" }
        })
      : [];
    const ranges = salary
      ? []
      : (
          await db.contract.findMany({
            where: { employeeId: { in: employees.map((e) => e.id) }, status: "active" },
            select: { employeeId: true, startDate: true, endDate: true }
          })
        ).map((c) => ({ employeeId: c.employeeId, start: iso(c.startDate), end: c.endDate ? iso(c.endDate) : null }));
    const used = new Set<string>();
    const results = inputs.map(({ row, cells: c }) => {
      const errors: Issue[] = [];
      const err = (column: string, message = "Không nhận diện được") => errors.push({ column, message });
      const data: Data = { cells: c, employeeId: "", name: "" };
      if (policy.requireApproval) err("code", "Hợp đồng cần trình duyệt. Hãy dùng trang tạo hoặc sửa hợp đồng.");
      const found = contracts.filter((item) => item.code && lower(item.code) === lower(c.code ?? ""));
      // Resolve only inside the intersection of contract and salary scopes. Never disclose
      // whether a code outside that scope exists, or attach other validation to an unknown row.
      if (salary && (found.length !== 1 || found[0].status !== "active")) {
        err("code", c.code ? "Mã hợp đồng không tồn tại" : "Mã hợp đồng bắt buộc phải nhập");
        return { row, data, errors };
      }
      const required = salary ? salaryFields : recordFields;
      for (const f of required) if (f.required && !c[f.key]) err(f.key, "Không được để trống.");
      const key = lower(c.code ?? "") + (salary ? "/" + c.effectiveFrom : "");
      if (used.has(key)) err("code", "Trùng dữ liệu trong file.");
      used.add(key);
      const period = parsePeriod(c, pay, salary, errors);
      if (salary) {
        const contract = found[0];
        data.contractId = contract.id;
        data.employeeId = contract.employeeId;
        data.name = contract.employee.fullName;
        data.period = period;
        data.version = contract.updatedAt.toISOString();
        if (c.effectiveFrom < iso(contract.startDate) || (contract.endDate && c.effectiveFrom > iso(contract.endDate)))
          err("effectiveFrom", "Ngày áp dụng ngoài thời hạn hợp đồng.");
        if (period) {
          const test = plainToInstance(CreateContractDto, {
            employeeId: "qa",
            contractTypeId: "qa",
            startDate: c.effectiveFrom,
            salaryProfiles: [period]
          });
          if (validateSync(test).length) err("effectiveFrom", "Ngày áp dụng, ghi chú hoặc khoản lương không hợp lệ.");
        }
      } else {
        const employee = resolveValue(employees, c.employeeCode ?? "");
        const type = resolveValue(types, c.contractTypeId ?? "");
        if (!employee) err("employeeCode");
        else {
          data.employeeId = employee.id;
          data.name = employee.fullName;
        }
        if (!type) err("contractTypeId");
        if (taken.has(lower(c.code ?? ""))) err("code", "Mã hợp đồng đã tồn tại.");
        const dto: CreateContractDto = {
          employeeId: data.employeeId,
          contractTypeId: type?.id ?? "",
          code: policy.allowCodeEdit ? c.code : undefined,
          startDate: c.startDate,
          endDate: c.endDate,
          signedDate: c.signedDate,
          workingHours: c.workingHours,
          note: c.note,
          authorizationNumber: c.authorizationNumber,
          workMode: c.workMode ? (modes[lower(c.workMode)] ?? c.workMode) : undefined,
          currencyCode: c.currencyCode?.toUpperCase(),
          exchangeRate: c.exchangeRate?.replace(",", "."),
          salaryProfiles: period ? [period] : undefined
        };
        const lookup: Record<string, { id: string; name?: string; code?: string }[]> = {
          departmentId: depts,
          positionId: positions,
          jobTitleId: titles,
          jobLevelId: levels,
          workplaceId: places,
          signerId: employees
        };
        for (const [key, list] of Object.entries(lookup))
          if (c[key]) {
            const value = resolveValue(list, c[key]);
            if (value) Object.assign(dto, { [key]: value.id });
            else err(key);
          }
        if (c.parent) err("parent", "Hãy dùng Gia hạn để liên kết hợp đồng cha.");
        if (c.digital && !["0", "không", "chưa tạo", "false"].includes(lower(c.digital)))
          err("digital", "Chưa kết nối dịch vụ ký số.");
        if (
          c.status &&
          ![
            "đang hiệu lực",
            "còn hiệu lực",
            "chưa hiệu lực",
            "hiệu lực",
            "hết hiệu lực",
            "hết hạn",
            "chưa có hiệu lực",
            "active"
          ].includes(lower(c.status))
        )
          err("status", "Không thể thanh lý hoặc thay thế bằng import.");
        for (const issue of validateSync(plainToInstance(CreateContractDto, dto)))
          err(issue.property, "Dữ liệu không hợp lệ. Kiểm tra độ dài, ngày tháng và định dạng.");
        if (!errors.length) {
          const range = {
            employeeId: data.employeeId,
            start: dto.startDate,
            end: dto.endDate ?? suggestEndDate(dto.startDate, type?.durationMonths)
          };
          if (range.end && range.end < range.start) err("endDate", "Ngày kết thúc trước ngày bắt đầu.");
          if (ranges.some((r) => r.employeeId === data.employeeId && rangesOverlap(r, range)))
            err("startDate", "Thời hạn trùng hợp đồng khác.");
          if (c.status) {
            const today = iso(new Date(Date.now() + 7 * 3600000));
            const allowed =
              range.start > today
                ? ["chưa hiệu lực", "chưa có hiệu lực"]
                : range.end && range.end < today
                  ? ["hết hiệu lực", "hết hạn"]
                  : ["active", "đang hiệu lực", "còn hiệu lực", "hiệu lực"];
            if (!allowed.includes(lower(c.status))) err("status", "Tình trạng không khớp ngày hiệu lực.");
          }
          if (!errors.length) ranges.push(range);
        }
        data.dto = dto;
      }
      if (period) {
        const live = profiles.filter(
          (p) => p.employeeId === data.employeeId && (!p.effectiveTo || p.effectiveTo >= p.effectiveFrom)
        );
        if (
          live.some(
            (p) =>
              iso(p.effectiveFrom) === period.effectiveFrom &&
              (!data.contractId || p.sourceType !== "contract" || p.sourceId !== data.contractId)
          )
        )
          err(salary ? "effectiveFrom" : "startDate", "Kỳ lương thuộc nguồn khác.");
        data.version = (data.version ?? "") + JSON.stringify(live);
      }
      return { row, data, errors };
    });
    if (opts.replace) {
      const bad = new Set(results.filter((r) => r.errors.length).map((r) => lower(r.data.cells.code ?? "")));
      for (const r of results)
        if (!r.errors.length && bad.has(lower(r.data.cells.code)))
          r.errors.push({ column: "code", message: "Giữ nguyên các kỳ cũ vì có dòng lỗi cùng hợp đồng." });
    }
    return results;
  }
}
