import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { pageArgs, paginated } from "../../common/pagination/list-query";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ATTENDANCE_READ_PERMISSIONS, ATTENDANCE_SETUP_PERMISSION } from "./automatic-attendance.permissions";
import { AttendancePeriodService } from "./attendance-period.service";
import { AttendanceRecalcService } from "./attendance-recalc.service";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import { localDate } from "./engine/zoned-time";
import { automaticSearchWhere } from "./automatic-search";
import { AUTOMATIC_TAB_FIELDS, automaticTabFilterWhere, parseAttendanceTabFilter } from "./attendance-tab-filter";
import type { AutomaticImportLineDto, AutomaticAttendanceDatesDto, AutomaticAttendanceQueryDto, AutomaticAttendanceRowDto } from "./automatic-attendance.dto";

type ImportLine = AutomaticImportLineDto & { error?: string; employeeId?: string };
const person = { id: true, code: true, fullName: true, startDate: true, endDate: true,
  department: { select: { id: true, name: true } }, position: { select: { id: true, name: true } }, jobTitle: { select: { id: true, name: true } } } satisfies Prisma.EmployeeSelect;
const iso = (date: Date) => date.toISOString().slice(0, 10);
export function parseAutomaticDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || iso(date) !== value || value < "1900-01-01" || value > "2199-12-31") throw new BadRequestException("Ngày không hợp lệ.");
  return date;
}
function validateDates(input: AutomaticAttendanceDatesDto) {
  const startDate = parseAutomaticDate(input.startDate);
  const endDate = parseAutomaticDate(input.endDate);
  if (startDate && endDate && startDate > endDate) throw new BadRequestException("Ngày kết thúc không được trước ngày bắt đầu.");
  return { startDate, endDate };
}
export function overlappingDates(a: { startDate: Date | null; endDate: Date | null }, b: { startDate: Date | null; endDate: Date | null }) {
  return (!a.startDate || !b.endDate || a.startDate <= b.endDate) && (!b.startDate || !a.endDate || b.startDate <= a.endDate);
}
type Dates = ReturnType<typeof validateDates>;
type Employment = { startDate: Date; endDate: Date | null };
// The list and the asynchronous export use the same filters and stable sort.
export async function automaticListArgs(prisma: PrismaService, employeeWhere: Prisma.EmployeeWhereInput, query: AutomaticAttendanceQueryDto) {
  const from = parseAutomaticDate(query.from), to = parseAutomaticDate(query.to);
  if (from && to && from > to) throw new BadRequestException("Khoảng ngày không hợp lệ.");
  const term = query.q?.trim();
  const filters:Prisma.AutomaticAttendanceRuleWhereInput[]=[];
  if(query.departmentId)filters.push({employee:{departmentId:query.departmentId}});
  if(query.jobTitleId)filters.push({employee:{jobTitleId:query.jobTitleId}});
  if(term)filters.push({employee:{OR:[{code:{contains:term,mode:"insensitive"}},{fullName:{contains:term,mode:"insensitive"}}]}});
  const interval:Prisma.AutomaticAttendanceRuleWhereInput[]=[];
  if(from)interval.push({OR:[{endDate:null},{endDate:{gte:from}}]});
  if(to)interval.push({OR:[{startDate:null},{startDate:{lte:to}}]});
  if(interval.length)filters.push({AND:interval});
  const tabFilter=parseAttendanceTabFilter(query.filter,AUTOMATIC_TAB_FIELDS);
  const criteria=query.criteria?.trim();
  const departments=tabFilter.length||criteria?await prisma.department.findMany({select:{id:true,parentId:true}}):[];
  const tabWhere=tabFilter.length ? [automaticTabFilterWhere(tabFilter,departments)] : [];
  if (criteria) tabWhere.push(automaticSearchWhere(criteria, departments));
  const where:Prisma.AutomaticAttendanceRuleWhereInput={AND:[{employee:employeeWhere},...(query.ruleId?[{id:query.ruleId}]:[]),...tabWhere,...(filters.length?[{[query.match==="or"?"OR":"AND"]:filters}]:[])]};
  const direction = query.order ?? "asc";
  const sorts: Record<string,Prisma.AutomaticAttendanceRuleOrderByWithRelationInput> = {
    code:{employee:{code:direction}}, fullName:{employee:{fullName:direction}}, startDate:{startDate:direction}, endDate:{endDate:direction},
    department:{employee:{department:{name:direction}}}, position:{employee:{position:{name:direction}}}, jobTitle:{employee:{jobTitle:{name:direction}}},
  };
  const chosen = query.sort && Object.hasOwn(sorts,query.sort) ? sorts[query.sort] : undefined;
  // The default department view and explicit department sort use the same
  // stable order for ties. A later start date does not imply a newer record.
  const orderBy: Prisma.AutomaticAttendanceRuleOrderByWithRelationInput[] =
    !chosen || query.sort === "department"
      ? [chosen ?? { employee: { department: { name: "asc" } } }, { createdAt: "asc" }, { id: "asc" }]
      : [chosen, { id: "asc" }];
  return { where, orderBy };
}

@Injectable()
export class AutomaticAttendanceService {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService, private readonly audit: AuditService,
    private readonly periods: AttendancePeriodService, private readonly recalc: AttendanceRecalcService, private readonly calculation: AttendanceCalculationService) {}

  async list(user: AuthenticatedUser, query: AutomaticAttendanceQueryDto) {
    const scope = await this.scopes.resolve(user, ATTENDANCE_READ_PERMISSIONS);
    const { where, orderBy } = await automaticListArgs(this.prisma, this.scopes.employeeWhere(scope), query);
    const { skip, take } = pageArgs(query);
    const [items, total] = await Promise.all([this.prisma.automaticAttendanceRule.findMany({ where, include: { employee: { select: person } },
      skip, take, orderBy }),
      this.prisma.automaticAttendanceRule.count({ where })]);
    return paginated(items, total, query);
  }
  async options(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    return this.prisma.employee.findMany({ where: { AND: [this.scopes.employeeWhere(scope), { status: { not: "resigned" } }] }, select: person, orderBy: { code: "asc" } });
  }
  private async personInScope(user: AuthenticatedUser, employeeId: string) {
    const scope = await this.scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    const employee = await this.prisma.employee.findFirst({ where: { AND: [{ id: employeeId }, this.scopes.employeeWhere(scope)] }, select: person });
    if (!employee) throw new NotFoundException("Không tìm thấy nhân sự trong phạm vi.");
    return employee;
  }
  private async existing(user: AuthenticatedUser, id: string) {
    const scope = await this.scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    const row = await this.prisma.automaticAttendanceRule.findFirst({ where: { id, employee: this.scopes.employeeWhere(scope) }, include: { employee: { select: person } } });
    if (!row) throw new NotFoundException("Không tìm thấy bản ghi.");
    return row;
  }
  private range(dates: Dates, employee: Employment, timezone: string, today: string) {
    const employmentStart = localDate(employee.startDate.getTime(), timezone);
    const employmentEnd = employee.endDate ? localDate(employee.endDate.getTime(), timezone) : "2199-12-31";
    const from = dates.startDate && iso(dates.startDate) > employmentStart ? iso(dates.startDate) : employmentStart;
    const effectiveTo = [dates.endDate ? iso(dates.endDate) : "2199-12-31", employmentEnd].sort()[0];
    const to = [effectiveTo, today].sort()[0];
    return { from, to, effectiveTo };
  }
  private async assertOpen(ranges: ReturnType<AutomaticAttendanceService["range"]>[]) {
    for (const range of ranges) if (range.from <= range.effectiveTo) await this.periods.assertRangeOpen(range.from, range.effectiveTo);
  }
  private async requestRecalc(user: AuthenticatedUser, employeeId: string, ranges: ReturnType<AutomaticAttendanceService["range"]>[]) {
    for (const range of ranges) if (range.from <= range.to) await this.recalc.request({ from: range.from, to: range.to, employeeIds: [employeeId], reason: "schedule", requestedById: user.account?.id });
  }
  private auditData(user: AuthenticatedUser, action: string, id: string, before: unknown, after: unknown) {
    const json = (value: unknown) => value == null ? Prisma.DbNull : JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
    return { ...this.audit.contextFields(), actorId: user.account?.employeeId ?? null, action, entityType: "AutomaticAttendanceRule", entityId: id, beforeValue: json(before), afterValue: json(after) };
  }
  async importRows(user: AuthenticatedUser, input: AutomaticImportLineDto[]) {
    if (!user.account || !input.length || input.length > 100) throw new BadRequestException("Mỗi lần nhập từ 1 đến 100 dòng.");
    const started = new Date().toISOString();
    const scope = await this.scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    const people = await this.prisma.employee.findMany({
      where: { AND: [this.scopes.employeeWhere(scope), { code: { in: input.map(row => row.code.trim()) }, status: { not: "resigned" } }] },
      select: { id: true, code: true }
    });
    const existing = [...await this.prisma.automaticAttendanceRule.findMany({
      where: { employeeId: { in: people.map(p => p.id) } }, select: { employeeId:true, startDate:true, endDate:true }
    })];
    const valid: AutomaticAttendanceRowDto[] = [];
    const rows: ImportLine[] = input.map(row => {
      const employee = people.find(p => p.code === row.code.trim());
      if (!employee) return { ...row, error: "Không nhận diện được" };
      try {
        const dates = validateDates(row);
        if (existing.some(r => r.employeeId === employee.id && overlappingDates(r, dates))) {
          return { ...row, error: "Nhân sự đã có khoảng tự động chấm công trùng ngày." };
        }
        existing.push({ employeeId:employee.id, ...dates });
        valid.push({ employeeId: employee.id, startDate:row.startDate || null, endDate:row.endDate || null });
        return { ...row, employeeId: employee.id };
      } catch (e) {
        if (!(e instanceof BadRequestException)) throw e;
        return { ...row, error: e.message };
      }
    });
    const job = crypto.randomUUID();
    await this.saveRows(user, valid, { job, started, rows });
    return { job };
  }

  // Keep the audit trail immutable. Removing a batch from history never removes its schedules.
  async removeImports(user: AuthenticatedUser, ids: string[]) {
    const account = user.account;
    if (!account || !ids.length || ids.length>100) throw new BadRequestException();
    return this.prisma.$transaction(async tx => {
      const owner = { actorAccountId:account.id, entityType:"AutomaticAttendanceImport", entityId:{in:ids} };
      const available = await tx.auditLog.count({where:{...owner,action:"automatic_attendance.import"}});
      const removed = await tx.auditLog.count({where:{...owner,action:"automatic_attendance.import_removed"}});
      if (removed || available !== ids.length) throw new NotFoundException("Không tìm thấy lần import.");
      return tx.auditLog.createMany({data:ids.map(entityId=>({
        ...this.audit.contextFields(), actorAccountId:account.id, actorId:account.employeeId,
        entityType:"AutomaticAttendanceImport", entityId, action:"automatic_attendance.import_removed"
      }))});
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async importHistory(user: AuthenticatedUser, job?: string) {
    if (!user.account) throw new NotFoundException();
    const owner = { actorAccountId:user.account.id, entityType:"AutomaticAttendanceImport" };
    const hidden = await this.prisma.auditLog.findMany({
      where:{...owner,action:"automatic_attendance.import_removed",...(job ? {entityId:job} : {})}, select:{entityId:true}
    });
    if (job && hidden.length) throw new NotFoundException("Không tìm thấy lần import.");
    const records = await this.prisma.auditLog.findMany({
      where: { ...owner, action:"automatic_attendance.import", entityId:job || {notIn:hidden.map(h=>h.entityId)} },
      orderBy: { createdAt:"desc" }, take:job ? 1 : 100,
      select: { entityId:true, createdAt:true, afterValue:true, actorAccount:{select:{displayName:true}} }
    });
    if (job && !records.length) throw new NotFoundException("Không tìm thấy lần import.");
    const people = job ? await this.options(user) : [];
    const allowed = new Map(people.map(p => [p.id, p.fullName]));
    return records.map(record => {
      const { started, rows } = record.afterValue as unknown as { started:string; rows:ImportLine[] };
      return { job:record.entityId, started, ended:record.createdAt, name:record.actorAccount?.displayName,
        total:rows.length, created:rows.filter(r=>!r.error).length,
        rows: job ? rows.map(r=>r.employeeId && !allowed.has(r.employeeId) ? { code:"—", error:"Ngoài phạm vi" } :
          { code:r.code, startDate:r.startDate, endDate:r.endDate, error:r.error,
            recognizedName: r.employeeId && !r.error ? allowed.get(r.employeeId) : undefined }) : [] };
    });
  }

  async create(user: AuthenticatedUser, input: AutomaticAttendanceRowDto[]) {
    return this.saveRows(user, input);
  }

  private async saveRows(user: AuthenticatedUser, input: AutomaticAttendanceRowDto[], batch?: {job:string; started:string; rows:ImportLine[]}) {
    const timezone = await this.calculation.timezone(), today = localDate(Date.now(), timezone);
    const rows = await Promise.all(input.map(async row => { const employee = await this.personInScope(user, row.employeeId); const dates = validateDates(row); return { employee, dates, range: this.range(dates, employee, timezone, today) }; }));
    await this.assertOpen(rows.map(row => row.range));
    const saved = await this.prisma.$transaction(async tx => {
      const result = [];
      for (const row of rows) {
        const existing = await tx.automaticAttendanceRule.findMany({ where: { employeeId: row.employee.id } });
        if (existing.some(item => overlappingDates(item, row.dates))) throw new ConflictException("Nhân sự đã có khoảng tự động chấm công trùng ngày.");
        const created = await tx.automaticAttendanceRule.create({ data: { employeeId: row.employee.id, ...row.dates } });
        await tx.auditLog.create({ data: this.auditData(user, "automatic_attendance.create", created.id, null, created) });
        result.push(created);
      }
      if (batch) {
        await tx.auditLog.create({ data: {
          ...this.audit.contextFields(), actorAccountId:user.account!.id, actorId:user.account!.employeeId,
          entityType:"AutomaticAttendanceImport", entityId:batch.job, action:"automatic_attendance.import",
          afterValue: JSON.parse(JSON.stringify({ started: batch.started, rows: batch.rows })) as Prisma.InputJsonValue
        } });
      }
      return result;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    for (const row of rows) await this.requestRecalc(user, row.employee.id, [row.range]);
    return saved;
  }
  async update(user: AuthenticatedUser, id: string, input: AutomaticAttendanceDatesDto) {
    const before = await this.existing(user, id), dates = validateDates(input);
    const timezone = await this.calculation.timezone(), today = localDate(Date.now(), timezone);
    const ranges = [this.range(before, before.employee, timezone, today), this.range(dates, before.employee, timezone, today)];
    await this.assertOpen(ranges);
    const saved = await this.prisma.$transaction(async tx => {
      const existing = await tx.automaticAttendanceRule.findMany({ where: { employeeId: before.employeeId, id: { not: id } } });
      if (existing.some(item => overlappingDates(item, dates))) throw new ConflictException("Nhân sự đã có khoảng tự động chấm công trùng ngày.");
      const updated = await tx.automaticAttendanceRule.update({ where: { id, updatedAt: before.updatedAt }, data: dates });
      await tx.auditLog.create({ data: this.auditData(user, "automatic_attendance.update", id, before, updated) });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.requestRecalc(user, before.employeeId, ranges);
    return saved;
  }
  async remove(user: AuthenticatedUser, id: string) {
    await this.removeMany(user,[id]);
    return {id};
  }
  async removeMany(user:AuthenticatedUser, ids:string[]) {
    const rows=await Promise.all([...new Set(ids)].map(id=>this.existing(user,id)));
    const timezone=await this.calculation.timezone(),today=localDate(Date.now(),timezone);
    const ranges=rows.map(row=>this.range(row,row.employee,timezone,today));
    await this.assertOpen(ranges);
    await this.prisma.$transaction(async tx=>{
      for(const row of rows){
        await tx.automaticAttendanceRule.delete({where:{id:row.id,updatedAt:row.updatedAt}});
        await tx.auditLog.create({data:this.auditData(user,"automatic_attendance.delete",row.id,row,null)});
      }
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    for(let i=0;i<rows.length;i++)await this.requestRecalc(user,rows[i].employeeId,[ranges[i]]);
    return {ids:rows.map(row=>row.id)};
  }
}
