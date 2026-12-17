import { randomUUID } from "node:crypto";
import { parseShiftLine, shiftFields } from "./shift-import";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { ShiftImportDto } from "./shifts.dto";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { JobCatalogStatus, Prisma, type Shift } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { readOvertimeSegments, readSegments, requiredMinutesFor, validateOvertimeSegments, validateSegments, validateShiftTimes, type MidShiftOvertimeMode } from "./shift-rules";
import type { CreateShiftDto, UpdateAttendancePolicyDto, UpdateShiftDto } from "./shifts.dto";

const POLICY_ID = "default";
// Policy fields that never change a figure: reminders (AT-23) and scheduling limits (AT-28).
// AT-44/46/47/48/50: how codes are matched at sync, who may view or create, and how times show do not move a figure.
const NON_FIGURE_FIELDS = new Set([
  "missingPunchReminder", "missingPunchReminderTime", "shiftEditWindowDays", "shiftCreateAheadDays",
  "attendanceCodeSource", "personalTimesheetMonths", "advanceWorkdays", "holidayCreateScopes", "timeFormat",
  "mobileSalaryFromMain", "concurrentSalaryByDepartment"
]);

const SHIFT_USAGE = {
  _count: { select: { departmentsDefault: true, policiesDefault: true, shiftAssignments: true } }
} satisfies Prisma.ShiftInclude;

type ShiftWithUsage = Prisma.ShiftGetPayload<{ include: typeof SHIFT_USAGE }>;

function toView(shift: ShiftWithUsage) {
  const { _count, sourceWorkUnits, workUnits, ...rest } = shift;
  return {
    ...rest,
    workUnits: Number(sourceWorkUnits ?? workUnits),
    requiredMinutes: requiredMinutesFor(rest),
    usage: { departmentDefaults: _count.departmentsDefault, companyDefault: _count.policiesDefault > 0, assignments: _count.shiftAssignments }
  };
}

// Shift catalogue (AT-05, AT-06) and the company attendance policy. Shifts in use are archived, not
// deleted, so past schedules and results keep their meaning.
@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly recalc: AttendanceRecalcService
  ) {}

  async findAll(includeArchived = false) {
    const shifts = await this.prisma.shift.findMany({
      where: includeArchived ? undefined : { status: JobCatalogStatus.active },
      include: SHIFT_USAGE,
      orderBy: [{ status: "asc" }, { startMinute: "asc" }, { code: "asc" }]
    });

    return shifts.map(toView);
  }

  async importBatches(user:AuthenticatedUser, job?:string) {
    if(!user.account) throw new NotFoundException();
    const entries=await this.prisma.auditLog.findMany({
      where:{actorAccountId:user.account.id,action:"shift.import",entityType:"ShiftImport",entityId:job||undefined},
      orderBy:{createdAt:"desc"},take:job?1:100,
      select:{entityId:true,createdAt:true,afterValue:true,actorAccount:{select:{displayName:true}}}
    });
    if(job&&!entries.length)throw new NotFoundException("Không tìm thấy lần import.");
    return {labels:shiftFields,batches:entries.map(e=>{
      const data=e.afterValue as {started:string; fields:number[];columns?:string[];rows:Array<{error?:string}>};
      return {job:e.entityId,actor:e.actorAccount?.displayName,started:data.started,finished:e.createdAt,
        total:data.rows.length,success:data.rows.filter(r=>!r.error).length,fields:data.fields,columns:data.columns,...(job?{rows:data.rows}:{})};
    })};
  }

  async importShifts(body:ShiftImportDto,user:AuthenticatedUser) {
    const account=user.account;
    if(!account)throw new NotFoundException();
    if(![0,1,9].every(i=>body.fields.includes(i))||body.rows.some(r=>r.cells.length!==body.fields.length))
      throw new BadRequestException("Chọn đủ Mã ca, Tên ca và Tổng công cho mỗi dòng.");
    if(body.columns && body.columns.length!==body.fields.length) throw new BadRequestException("Chọn đủ cột tương ứng với các trường.");
    const job=randomUUID(), started=new Date().toISOString();
    const select={id:true,name:true,code:true} as const;
    const [departments,positions,levels,titles,locations]=await Promise.all([
      this.prisma.department.findMany({select}),
      this.prisma.jobPosition.findMany({where:{status:"active"},select}),
      this.prisma.jobLevel.findMany({where:{status:"active"},select:{id:true,name:true}}),
      this.prisma.jobTitle.findMany({where:{status:"active"},select}),
      this.prisma.attendanceLocation.findMany({where:{status:"active"},select:{id:true,name:true,type:true}})
    ]);
    const refs={departments,positions,levels,titles,locations};
    const parsed=body.rows.map(({cells})=>{
      try {
        const {dto,active,minutes,importBlankOvernight,importBlankMidOvertime}=parseShiftLine(body.fields,cells,refs);
        const data={...this.shiftData(dto),importBlankOvernight,importBlankMidOvertime};
        if(minutes!==null && data.requiredMinutes!==minutes)throw new Error("Tổng giờ không khớp thời gian làm việc.");
        return {cells,data:{...data,status:active?JobCatalogStatus.active:JobCatalogStatus.archived,archivedAt:active?null:new Date()}};
      } catch(e) {
        return {cells,error:e instanceof Error?e.message:"Dữ liệu không hợp lệ."};
      }
    });
    const actor={...this.audit.contextFields(),actorAccountId:account.id,actorId:account.employeeId};
    const result=await this.prisma.$transaction(async tx=>{
      const rows:Array<{cells:string[];error?:string;id?:string}>=[];
      let detect=false;
      for(const item of parsed){
        const {cells,data}=item;
        if(!data){ rows.push({cells,error:item.error});continue; }
        const id=randomUUID();
        const saved=await tx.shift.createMany({data:[{...data,id}],skipDuplicates:true});
        if(!saved.count){ rows.push({cells,error:"Mã ca đã tồn tại."});continue; }
        rows.push({cells,id});
        await tx.auditLog.create({data:{...actor,entityType:"Shift",entityId:id,action:"shift.create",afterValue:{code:data.code,job}}});
        if(data.autoDetect&&data.status==="active")detect=true;
      }
      await tx.auditLog.create({data:{...actor,entityType:"ShiftImport",entityId:job,action:"shift.import",afterValue:{started,fields:body.fields,...(body.columns?{columns:body.columns}:{}),rows}}});
      return {job,success:rows.filter(r=>!r.error).length,total:rows.length,detect};
    },{timeout:30000});
    if(result.detect)await this.recalc.rulesChanged("shift",account.employeeId??undefined);
    return result;
  }

  async create(dto: CreateShiftDto, actorId?: string) {
    const data = {
      ...this.shiftData(dto),
      ...(dto.active === false ? { status: JobCatalogStatus.archived, archivedAt: new Date() } : {}),
    };
    await this.assertTargets(data);

    try {
      const shift = await this.prisma.shift.create({ data, include: SHIFT_USAGE });
      await this.writeAudit("shift.create", "Shift", shift.id, null, shift, actorId);
      return toView(shift);
    } catch (error) {
      throw this.uniqueCode(error);
    }
  }

  async update(id: string, dto: UpdateShiftDto, actorId?: string) {
    const before = await this.findShift(id);

    const inactive = before.status === JobCatalogStatus.archived;
    if (inactive && typeof dto.active !== "boolean") {
      throw new ConflictException("Chọn trạng thái hoạt động khi sửa ca đã lưu trữ.");
    }

    if (dto.active === false && (before._count.policiesDefault || before._count.departmentsDefault)) {
      throw new ConflictException("Đổi ca mặc định trước khi ngừng hoạt động.");
    }
    const data = {
      ...this.shiftData({ ...this.asDto(before), ...dto }),
      // A name/status-only edit must not invent values for blank import cells.
      ...(before.importBlankOvernight && (
        (dto.startMinute != null && dto.startMinute !== before.startMinute) ||
        (dto.endMinute != null && dto.endMinute !== before.endMinute)
      ) ? {importBlankOvernight:false} : {}),
      ...(before.importBlankMidOvertime && dto.midShiftOvertimeMode != null &&
        dto.midShiftOvertimeMode !== before.midShiftOvertimeMode ? {importBlankMidOvertime:false} : {}),
      // An edit to an inactive shift must not briefly activate it or reset its archive date.
      ...(dto.active === true && inactive ? { status: JobCatalogStatus.active, archivedAt: null } : {}),
      ...(dto.active === false && !inactive ? { status: JobCatalogStatus.archived, archivedAt: new Date() } : {}),
    };
    await this.assertTargets(data);

    try {
      const shift = await this.prisma.shift.update({ where: { id }, data, include: SHIFT_USAGE });
      await this.writeAudit("shift.update", "Shift", id, before, shift, actorId);
      await this.recalcIfUsed(before, actorId, shift.autoDetect || Boolean(before.autoAttendance) !== Boolean(shift.autoAttendance)
        || JSON.stringify(before.autoCheckoutLevelIds ?? []) !== JSON.stringify(shift.autoCheckoutLevelIds ?? [])
        || JSON.stringify(before.autoCheckoutPositionIds ?? []) !== JSON.stringify(shift.autoCheckoutPositionIds ?? []));
      return toView(shift);
    } catch (error) {
      throw this.uniqueCode(error);
    }
  }

  async archive(id: string, actorId?: string) {
    const before = await this.findShift(id);
    if (before.status === JobCatalogStatus.archived) return toView(before);

    if (before._count.policiesDefault > 0 || before._count.departmentsDefault > 0) {
      throw new ConflictException("Ca đang là ca mặc định của công ty hoặc phòng ban. Đổi ca mặc định trước khi lưu trữ.");
    }

    const shift = await this.prisma.shift.update({
      where: { id },
      data: { status: JobCatalogStatus.archived, archivedAt: new Date() },
      include: SHIFT_USAGE
    });
    await this.writeAudit("shift.archive", "Shift", id, before, shift, actorId);
    await this.recalcIfUsed(before, actorId);
    return toView(shift);
  }

  async restore(id: string, actorId?: string) {
    const before = await this.findShift(id);
    if (before.status === JobCatalogStatus.active) return toView(before);

    const shift = await this.prisma.shift.update({
      where: { id },
      data: { status: JobCatalogStatus.active, archivedAt: null },
      include: SHIFT_USAGE
    });
    await this.writeAudit("shift.restore", "Shift", id, before, shift, actorId);
    await this.recalcIfUsed(before, actorId);
    return toView(shift);
  }

  // Only a shift nothing points at can go; anything used is archived instead, so past schedules
  // keep their meaning.
  async remove(id: string, actorId?: string) {
    const shift = await this.findShift(id);

    if (shift._count.policiesDefault > 0 || shift._count.departmentsDefault > 0) {
      throw new ConflictException("Ca đang được dùng làm ca mặc định, hãy lưu trữ thay vì xoá.");
    }
    if (shift._count.shiftAssignments > 0) {
      throw new ConflictException("Ca đã được xếp cho nhân sự, hãy lưu trữ thay vì xoá.");
    }

    await this.prisma.shift.delete({ where: { id } });
    await this.writeAudit("shift.delete", "Shift", id, shift, null, actorId);
    return { id, deleted: true };
  }

  async getPolicy() {
    return this.prisma.attendancePolicy.upsert({
      where: { id: POLICY_ID },
      create: { id: POLICY_ID },
      update: {},
      include: { defaultShift: { select: { id: true, code: true, name: true, status: true } } }
    });
  }

  async updatePolicy(dto: UpdateAttendancePolicyDto, actorId?: string) {
    const before = await this.getPolicy();

    if (dto.timezone !== undefined && !this.isTimeZone(dto.timezone)) {
      throw new BadRequestException(`Múi giờ không hợp lệ: ${dto.timezone}`);
    }

    if (dto.defaultShiftId) {
      const shift = await this.prisma.shift.findUnique({ where: { id: dto.defaultShiftId }, select: { status: true } });
      if (!shift || shift.status !== JobCatalogStatus.active) {
        throw new BadRequestException("Ca mặc định phải là một ca đang hoạt động.");
      }
    }

    const { defaultShiftId, workWeekdays, ...rest } = dto;
    const policy = await this.prisma.attendancePolicy.update({
      where: { id: POLICY_ID },
      data: {
        ...rest,
        ...(workWeekdays ? { workWeekdays: [...workWeekdays].sort((a, b) => a - b) } : {}),
        ...(defaultShiftId !== undefined ? { defaultShiftId } : {})
      },
      include: { defaultShift: { select: { id: true, code: true, name: true, status: true } } }
    });
    await this.writeAudit("attendance_policy.update", "AttendancePolicy", POLICY_ID, before, policy, actorId);
    // Only a rule that changed value can move a figure; the form sends every field, and the
    // reminder settings (AT-23) never do.
    const affectsFigures = Object.keys(policy).some(
      (key) => key !== "updatedAt" && !NON_FIGURE_FIELDS.has(key) && JSON.stringify(policy[key as keyof typeof policy]) !== JSON.stringify(before[key as keyof typeof before])
    );
    if (affectsFigures) await this.recalc.rulesChanged("policy", actorId);

    return policy;
  }

  // A shift nobody works or defaults to cannot move any result.
  // A detected shift (AT-29) may apply to anyone on any day without an assignment, so changing one,
  // or turning detection on, recalculates as if it were in use.
  private async recalcIfUsed(shift: ShiftWithUsage, actorId?: string, detectedNow = false) {
    const used = shift._count.shiftAssignments > 0 || shift._count.departmentsDefault > 0 || shift._count.policiesDefault > 0 || shift.autoDetect || detectedNow;
    if (used) await this.recalc.rulesChanged("shift", actorId);
  }

  private shiftData(dto: CreateShiftDto) {
    // AT-30: a multi-segment shift is fixed, spans its segments, has no break and sums their units.
    const segments = dto.segments && dto.segments.length ? dto.segments.map(({ startMinute, endMinute, workUnits }) => ({ startMinute, endMinute, workUnits: Number(workUnits) })) : null;
    if (segments) {
      const problems = validateSegments(segments);
      if (problems.length) throw new BadRequestException(problems.join(" "));
    }
    const type = segments ? "fixed" : dto.type ?? "fixed";
    const times = {
      type,
      startMinute: segments ? segments[0].startMinute : dto.startMinute,
      endMinute: segments ? segments[segments.length - 1].endMinute : dto.endMinute,
      breakStartMinute: segments ? null : dto.breakStartMinute ?? null,
      breakEndMinute: segments ? null : dto.breakEndMinute ?? null,
      requiredMinutes: type === "flexible" ? dto.requiredMinutes ?? null : null,
      segments
    };
    if (dto.flexMode && dto.flexMode !== "none" && (segments || type === "flexible")) {
      throw new BadRequestException("Giờ vào linh hoạt cần một ca chính cố định.");
    }
    const overtimeSegments = (dto.overtimeSegments ?? []).map(({ startMinute, endMinute, nextDay, mode, workUnits }) => ({ startMinute, endMinute, nextDay: nextDay === true, mode, workUnits: workUnits ?? null }));
    const errors = [...(segments ? [] : validateShiftTimes(times)), ...(type === "fixed" ? validateOvertimeSegments(times, overtimeSegments) : overtimeSegments.length ? ["Ca linh hoạt không có ca làm thêm cố định."] : [])];

    if (errors.length > 0) {
      throw new BadRequestException(errors.join(" "));
    }

    return {
      code: dto.code.trim().toUpperCase(),
      name: dto.name.trim(),
      color: dto.color ?? null,
      ...times,
      segments: segments ?? Prisma.DbNull,
      // Fixed shifts store the derived figure too, so reports need not recompute it.
      requiredMinutes: requiredMinutesFor(times),
      workUnits: segments ? Math.round(segments.reduce((sum, item) => sum + item.workUnits, 0) * 100) / 100 : dto.workUnits ?? 1,
      sourceWorkUnits: !segments && dto.workUnits != null && Math.round(dto.workUnits * 100) / 100 !== dto.workUnits
        ? dto.workUnits : null,
      automationTargets: [...new Set(dto.automationTargets ?? [])],
      flexMode: dto.flexMode ?? "none",
      flexBeforeMinutes: dto.flexMode && dto.flexMode !== "none" ? dto.flexBeforeMinutes ?? 0 : 0,
      flexAfterMinutes: dto.flexMode && dto.flexMode !== "none" ? dto.flexAfterMinutes ?? 0 : 0,
      flexAfterLeave: dto.flexAfterLeave ?? false,
      autoOnHoliday: dto.autoOnHoliday ?? false,
      timeChangeLeave: dto.timeChangeLeave ?? false,
      midShiftPunchRequired: dto.midShiftPunchRequired ?? false,
      midShiftOvertimeMode: dto.midShiftOvertimeMode ?? "reject",
      midShiftLateEarly: dto.midShiftLateEarly ?? false,
      midShiftCheckoutWindowMinutes: dto.midShiftCheckoutWindowMinutes ?? null,
      midShiftCheckinWindowMinutes: dto.midShiftCheckinWindowMinutes ?? null,
      overtimeSegments: overtimeSegments.length ? overtimeSegments : Prisma.DbNull,
      overtimeOnShiftDate: dto.overtimeOnShiftDate ?? null,
      lateGraceMinutes: dto.lateGraceMinutes ?? null,
      earlyGraceMinutes: dto.earlyGraceMinutes ?? null,
      lateCountMode: dto.lateCountMode ?? null,
      missingPunchMode: dto.missingPunchMode ?? null,
      punchWindowBeforeMinutes: dto.punchWindowBeforeMinutes ?? null,
      punchWindowAfterMinutes: dto.punchWindowAfterMinutes ?? null,
      description: dto.description?.trim() || null,
      autoAttendance: dto.autoAttendance ?? false,
      autoCheckoutLevelIds: [...new Set(dto.autoCheckoutLevelIds ?? [])],
      autoCheckoutPositionIds: [...new Set(dto.autoCheckoutPositionIds ?? [])],
      autoDetect: dto.autoDetect ?? false,
      applyDepartmentIds: [...new Set(dto.applyDepartmentIds ?? [])],
      applyPositionIds: [...new Set(dto.applyPositionIds ?? [])],
      applyJobTitleIds: [...new Set(dto.applyJobTitleIds ?? [])],
      locationIds: [...new Set(dto.locationIds ?? [])]
    } satisfies Prisma.ShiftCreateInput;
  }

  private async assertTargets(data: { automationTargets: string[]; applyDepartmentIds: string[]; applyPositionIds: string[]; applyJobTitleIds: string[]; autoCheckoutPositionIds: string[]; autoCheckoutLevelIds: string[]; locationIds: string[] }) {
    if (data.automationTargets.length) {
      const take = (kind:string) => data.automationTargets.filter(id=>id.startsWith("@"+kind+":")).map(id=>id.slice(kind.length+2));
      const d=take("department"), p=take("position"), l=take("level"), j=take("jobTitle");
      const counts=await Promise.all([
        d.length ? this.prisma.department.count({where:{id:{in:d}}}) : 0,
        p.length ? this.prisma.jobPosition.count({where:{id:{in:p}}}) : 0,
        l.length ? this.prisma.jobLevel.count({where:{id:{in:l}}}) : 0,
        j.length ? this.prisma.jobTitle.count({where:{id:{in:j}}}) : 0
      ]);
      if(counts.reduce((sum,n)=>sum+n,0)!==data.automationTargets.length) throw new BadRequestException("Đối tượng áp dụng ca không hợp lệ.");
    }
    const targetPositions = [...new Set([...data.applyPositionIds, ...data.autoCheckoutPositionIds])];
    const [departments, positions, levels, locations, titles] = await Promise.all([
      data.applyDepartmentIds.length ? this.prisma.department.count({ where: { id: { in: data.applyDepartmentIds } } }) : 0,
      targetPositions.length ? this.prisma.jobPosition.count({ where: { id: { in: targetPositions } } }) : 0,
      data.autoCheckoutLevelIds.length ? this.prisma.jobLevel.count({ where: { id: { in: data.autoCheckoutLevelIds } } }) : 0,
      data.locationIds.length ? this.prisma.attendanceLocation.count({ where: { id: { in: data.locationIds } } }) : 0,
      data.applyJobTitleIds.length ? this.prisma.jobTitle.count({ where: { id: { in: data.applyJobTitleIds } } }) : 0
    ]);
    if (titles !== data.applyJobTitleIds.length) throw new BadRequestException("Có chức vụ không tồn tại.");
    if (levels !== data.autoCheckoutLevelIds.length) throw new BadRequestException("Có cấp bậc không tồn tại.");
    if (locations !== data.locationIds.length) throw new BadRequestException("Có điểm chấm công không tồn tại.");
    if (departments !== data.applyDepartmentIds.length) throw new BadRequestException("Có phòng ban áp dụng không tồn tại.");
    if (positions !== targetPositions.length) throw new BadRequestException("Có vị trí áp dụng không tồn tại.");
  }

  private asDto(shift: Shift): CreateShiftDto {
    return {
      code: shift.code,
      name: shift.name,
      type: shift.type,
      color: shift.color,
      startMinute: shift.startMinute,
      endMinute: shift.endMinute,
      breakStartMinute: shift.breakStartMinute,
      breakEndMinute: shift.breakEndMinute,
      requiredMinutes: shift.requiredMinutes,
      workUnits: Number(shift.sourceWorkUnits ?? shift.workUnits),
      lateGraceMinutes: shift.lateGraceMinutes,
      earlyGraceMinutes: shift.earlyGraceMinutes,
      lateCountMode: shift.lateCountMode,
      missingPunchMode: shift.missingPunchMode,
      punchWindowBeforeMinutes: shift.punchWindowBeforeMinutes,
      punchWindowAfterMinutes: shift.punchWindowAfterMinutes,
      automationTargets: shift.automationTargets,
      flexMode: shift.flexMode,
      flexBeforeMinutes: shift.flexBeforeMinutes,
      flexAfterMinutes: shift.flexAfterMinutes,
      flexAfterLeave: shift.flexAfterLeave,
      autoOnHoliday: shift.autoOnHoliday,
      autoAttendance: shift.autoAttendance,
      autoCheckoutLevelIds: shift.autoCheckoutLevelIds,
      autoCheckoutPositionIds: shift.autoCheckoutPositionIds,
      autoDetect: shift.autoDetect,
      applyDepartmentIds: shift.applyDepartmentIds,
      applyPositionIds: shift.applyPositionIds,
      applyJobTitleIds: shift.applyJobTitleIds,
      locationIds: shift.locationIds,
      description: shift.description,
      segments: readSegments(shift.segments),
      timeChangeLeave: shift.timeChangeLeave,
      midShiftPunchRequired: shift.midShiftPunchRequired,
      midShiftOvertimeMode: shift.midShiftOvertimeMode as MidShiftOvertimeMode,
      midShiftLateEarly: shift.midShiftLateEarly,
      midShiftCheckoutWindowMinutes: shift.midShiftCheckoutWindowMinutes,
      midShiftCheckinWindowMinutes: shift.midShiftCheckinWindowMinutes,
      overtimeSegments: readOvertimeSegments(shift.overtimeSegments),
      overtimeOnShiftDate: shift.overtimeOnShiftDate
    };
  }

  private async findShift(id: string) {
    const shift = await this.prisma.shift.findUnique({ where: { id }, include: SHIFT_USAGE });
    if (!shift) throw new NotFoundException(`Shift ${id} was not found`);
    return shift;
  }

  private uniqueCode(error: unknown) {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
      ? new ConflictException("Mã ca đã tồn tại.")
      : error;
  }

  private isTimeZone(value: string) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }

  private async writeAudit(action: string, entityType: string, entityId: string, before: unknown, after: unknown, actorId?: string) {
    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId,
        action,
        entityType,
        entityId,
        beforeValue: before === null ? undefined : (JSON.parse(JSON.stringify(before)) as Prisma.InputJsonValue),
        afterValue: after === null ? undefined : (JSON.parse(JSON.stringify(after)) as Prisma.InputJsonValue)
      }
    });
  }
}
