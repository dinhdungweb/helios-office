import { type TargetFilter,validateLocationTargets } from "./location-targets";
import { HttpException, BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { plainToInstance } from "class-transformer";
import { validate as checkRow } from "class-validator";
import { AttendanceLocationDto, type LocationBatchDto } from "./attendance-locations.dto";
import { codeKey, locationCode, locationKey } from "./attendance-location-code";
import { parseIpRange } from "./engine/location-check";
import { ddnsSettings, freshDdnsCheck, normalizeDdnsHost } from "./attendance-ddns";

// Valid check-in places (DV-07), like 1Office's "Chấm công GPS/Wifi" settings. Each place is one
// kind: a GPS point with a radius, a wifi network, or office IP ranges.

const LOCATION_INCLUDE = { workplace: { select: { id: true, name: true } } } satisfies Prisma.AttendanceLocationInclude;
const MAC = /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i;

const withCode = <T extends { code: string | null; number: number }>(place: T) => ({ ...place, code: locationCode(place) });

function assertFree(code: string, taken: Map<string, string>) {
  const owner = taken.get(codeKey(code));
  if (owner !== undefined) throw new BadRequestException(`Mã địa điểm ${code} trùng với "${owner}".`);
}
function freeCode(taken: Map<string, string>) {
  let number = taken.size + 1;
  while (taken.has(codeKey(locationCode({ code: null, number })))) number++;
  return locationCode({ code: null, number });
}

@Injectable()
export class AttendanceLocationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async findAll() {
    const locations = await this.prisma.attendanceLocation.findMany({ include: LOCATION_INCLUDE, orderBy: [{ status: "asc" }, { name: "asc" }] });
    const events = await this.prisma.auditLog.findMany({
      where:{entityType:"AttendanceLocation",entityId:{in:locations.map(item=>item.id)}, action:{in:["attendance_location.create","attendance_location.update"]}},
      select:{entityId:true,action:true,employee:{select:{fullName:true}},actorAccount:{select:{displayName:true}}},
      orderBy:{createdAt:"desc"},distinct:["entityId","action"]
    });
    const actors = new Map(events.map(event=>[event.entityId+event.action,event.employee?.fullName ?? event.actorAccount?.displayName]));
    return locations.map(item=>({
      ...withCode(item),
      ddnsStale: !!item.ddnsHost && !freshDdnsCheck(item.ddnsCheckedAt ?? item.updatedAt),
      createdBy:actors.get(item.id+"attendance_location.create") ?? null,
      updatedBy:actors.get(item.id+"attendance_location.update") ?? null
    }));
  }

  gpsOptions() {
    return this.prisma.attendanceLocation.findMany({where:{type:"gps",status:"active"},
      select:{id:true,name:true,code:true},orderBy:{name:"asc"}});
  }

  async targets(where:Prisma.EmployeeWhereInput, departmentIds?:string[]) {
    const [employees,departments]=await Promise.all([
      this.prisma.employee.findMany({where:{AND:[where,{status:{not:"resigned"}}]},select:{id:true,fullName:true,code:true},orderBy:{fullName:"asc"}}),
      this.prisma.department.findMany({where:{status:"active",...(departmentIds && {id:{in:departmentIds}})},select:{id:true,name:true,code:true},orderBy:{name:"asc"}})
    ]);
    return {employees:employees.map(({id,fullName,code})=>({id,name:fullName,code})),departments};
  }

  async history(id:string) {
    await this.find(id);
    const entries=await this.prisma.auditLog.findMany({where:{entityType:"AttendanceLocation",entityId:id,source:"domain"},
      orderBy:{createdAt:"desc"},take:200,select:{id:true,createdAt:true,action:true,beforeValue:true,afterValue:true,
        employee:{select:{fullName:true}},actorAccount:{select:{displayName:true}}}});
    const fields=["code","name","type","ssid","bssids","bssid","ipRanges","ddnsHost","ddnsAddresses","ddnsError","latitude","longitude","radiusMeters","note","status","employeeIds","departmentIds","workplaceId"];
    return entries.map(({id,createdAt,action,beforeValue,afterValue,employee,actorAccount})=>{
      const before=(beforeValue??{}) as Prisma.JsonObject, after=(afterValue??{}) as Prisma.JsonObject;
      const comparable = (record: Prisma.JsonObject, key: string) => {
        const value = record[key];
        return Array.isArray(value) && !value.length ? null : value ?? null;
      };
      return {id,createdAt,action,actor:employee?.fullName ?? actorAccount?.displayName ?? "Hệ thống",
        changes:fields.filter(k=>JSON.stringify(comparable(before,k))!==JSON.stringify(comparable(after,k)))
          .map(field=>({field,before:before[field]??null,after:after[field]??null}))};
    });
  }

  async imports(accountId:string) {
    return this.prisma.auditLog.findMany({where:{actorAccountId:accountId,entityType:"AttendanceLocationImport",action:"attendance_location.import"},
      orderBy:{createdAt:"desc"},take:100,select:{id:true,createdAt:true,afterValue:true}});
  }

  async importBatch(batch:LocationBatchDto,accountId:string,targets:Awaited<ReturnType<AttendanceLocationsService["targets"]>>,actorId?:string) {
    if (!batch.rows.length) throw new BadRequestException("Tệp không có dữ liệu.");
    const results:{row:number;code?:string;error?:string}[]=[];
    for(const [index,raw] of batch.rows.entries()) {
      const row=batch.firstRow+index;
      try {
        if(!raw || typeof raw!=="object" || Array.isArray(raw)) throw new BadRequestException("Dòng không hợp lệ.");
        if("invalidRow" in raw) {
          const detail=typeof raw.invalidRow==="string"?raw.invalidRow.slice(0,220):"Dòng không hợp lệ.";
          throw new BadRequestException(detail || "Dòng không hợp lệ.");
        }
        const dto=plainToInstance(AttendanceLocationDto,raw);
        const errors=await checkRow(dto,{whitelist:true,forbidNonWhitelisted:true});
        if(errors.length) throw new BadRequestException(Object.values(errors[0].constraints??{})[0] ?? "Sai kiểu dữ liệu.");
        if(!dto.code?.trim() || (dto.type==="gps") !== (batch.kind==="gps")) throw new BadRequestException("Thiếu mã hoặc sai loại điểm.");
        if(dto.type!=="gps" && (!dto.ssid?.trim() || (dto.type==="wifi" && !dto.bssid && !dto.bssids?.length))) throw new BadRequestException("Thiếu tên Wifi hoặc BSSID.");
        if(dto.type==="gps" && !dto.radiusMeters) throw new BadRequestException("Thiếu bán kính.");
        if(dto.employeeIds?.some(id=>!targets.employees.some(t=>t.id===id)) || dto.departmentIds?.some(id=>!targets.departments.some(t=>t.id===id))) throw new BadRequestException("Đối tượng nằm ngoài phạm vi.");
        const result=await this.create(dto,actorId,undefined,true);
        results.push({row,code:result.code});
      } catch(error) {
        if(!(error instanceof HttpException)) throw error;
        results.push({row,error:error.message});
      }
    }
    const summary={fileName:batch.fileName,kind:batch.kind,total:results.length,created:results.filter(r=>!r.error).length,results};
    await this.prisma.auditLog.create({data:{...this.audit.contextFields(),actorAccountId:accountId,actorId,action:"attendance_location.import",entityType:"AttendanceLocationImport",entityId:batch.kind,afterValue:summary}});
    return summary;
  }

  async create(dto: AttendanceLocationDto, actorId?: string,scope?:TargetFilter, deferDns = false) {
    const { ddnsHost, ...data } = await this.validate(dto,scope);
    const dns = await ddnsSettings(ddnsHost, data.status, undefined, deferDns);
    const location = await this.prisma.$transaction(async (tx) => {
      const taken = await this.takenKeys(tx);
      const code = dto.code?.trim() || freeCode(taken);
      assertFree(code, taken);
      return tx.attendanceLocation.create({ data: { ...data, ...dns, code }, include: LOCATION_INCLUDE });
    });
    await this.writeAudit("attendance_location.create", location.id, null, location, actorId);
    return withCode(location);
  }

  async update(id: string, dto: AttendanceLocationDto, actorId?: string,scope?:TargetFilter) {
    const before = await this.find(id);
    const { ddnsHost, ...data } = await this.validate({ ...dto,
      ddnsHost: dto.ddnsHost === undefined && dto.type !== "gps" ? before.ddnsHost : dto.ddnsHost,
      employeeIds: dto.employeeIds ?? before.employeeIds,
      departmentIds: dto.departmentIds ?? before.departmentIds,
      bssids: dto.bssids ?? (dto.bssid === before.bssid ? before.bssids : [])
    },scope);
    const dns = await ddnsSettings(ddnsHost, data.status, before);
    const location = await this.prisma.$transaction(async (tx) => {
      const code = dto.code?.trim();
      if (code && code !== locationCode(before)) {
        assertFree(code, await this.takenKeys(tx, id));
        if (codeKey(code) !== locationKey(before)) await this.assertUnused(tx, before, "đổi mã");
      }
      return tx.attendanceLocation.update({ where: { id }, data: { ...data, ...dns, ...(code ? { code } : {}) }, include: LOCATION_INCLUDE });
    });
    await this.writeAudit("attendance_location.update", id, before, location, actorId);
    return withCode(location);
  }

  // Check-in logs keep only the place's id and name. Formulas address a place by its code, so a place
  // they count cannot be removed (AT-64).
  async remove(id: string, actorId?: string) {
    const before = await this.find(id);
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      await this.assertUnused(tx, before, "xoá");
      if (await tx.shift.count({where:{locationIds:{has:id}}})) throw new ConflictException("Điểm đang được gắn với ca làm việc. Hãy gỡ khỏi ca trước khi xóa.");
      await tx.attendanceLocation.delete({ where: { id } });
    });
    await this.writeAudit("attendance_location.delete", id, before, null, actorId);
    return { id, deleted: true };
  }

  private lock(tx: Prisma.TransactionClient) {
    return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('attendance-location-code'))`;
  }

  // Column names already used by other places. The lock keeps two people from taking the same one.
  private async takenKeys(tx: Prisma.TransactionClient, except?: string) {
    await this.lock(tx);
    const places = await tx.attendanceLocation.findMany({ select: { id: true, name: true, code: true, number: true } });
    return new Map(places.filter((place) => place.id !== except).map((place) => [locationKey(place), place.name]));
  }

  private async assertUnused(tx: Prisma.TransactionClient, place: { code: string | null; number: number }, action: string) {
    const key = locationKey(place);
    const name = new RegExp(`(?<![A-Z0-9_])${key}(?![A-Z0-9_])`, "i");
    const templates = await tx.attendanceTemplate.findMany({ select: { name: true, formulaRows: true } });
    const using = templates.filter(({ formulaRows }) => Array.isArray(formulaRows)
      && !formulaRows.some((row) => (row as { scope?: string; key?: string }).scope === "DATES" && (row as { key?: string }).key === key)
      && formulaRows.some((row) => name.test(String((row as { expression?: unknown }).expression ?? ""))));
    if (using.length) throw new ConflictException(`Không thể ${action}: từ khóa ${key} đang được dùng trong mẫu bảng công ${using.slice(0, 3).map((item) => `"${item.name}"`).join(", ")}.`);
  }

  private async find(id: string) {
    const location = await this.prisma.attendanceLocation.findUnique({ where: { id } });
    if (!location) throw new NotFoundException("Không tìm thấy điểm chấm công.");
    return location;
  }

  // Keeps only the fields of the chosen kind, so a place never half-matches another kind.
  private async validate(dto: AttendanceLocationDto,scope?:TargetFilter) {
    if (dto.workplaceId) {
      const workplace = await this.prisma.workplace.findUnique({ where: { id: dto.workplaceId }, select: { id: true } });
      if (!workplace) throw new BadRequestException("Nơi làm việc không tồn tại.");
    }
    if (!dto.name.trim()) throw new BadRequestException("Nhập địa điểm.");
    if (dto.type !== "gps" && dto.employeeIds?.length) throw new BadRequestException("Địa chỉ Wifi chỉ áp dụng theo phòng ban.");
    const targets = await validateLocationTargets(this.prisma, dto.employeeIds, dto.departmentIds, scope);
    const ddnsHost = normalizeDdnsHost(dto.ddnsHost);
    if (ddnsHost && dto.type === "gps") throw new BadRequestException("Chỉ dùng DDNS cho địa chỉ chấm công Wifi.");
    const base = { ...targets, ddnsHost, name: dto.name.trim(), type: dto.type, workplaceId: dto.workplaceId || null, status: dto.status ?? "active", note: dto.note?.trim() || null };
    const empty = { bssids: [] as string[], latitude: null, longitude: null, radiusMeters: 100, ssid: null, bssid: null, ipRanges: [] as string[] };

    if (dto.type === "gps") {
      if (typeof dto.latitude !== "number" || typeof dto.longitude !== "number") throw new BadRequestException("Chọn vị trí trên bản đồ hoặc nhập vĩ độ, kinh độ.");
      return { ...base, ...empty, latitude: dto.latitude, longitude: dto.longitude, radiusMeters: dto.radiusMeters ?? 100 };
    }
    const ssid = dto.ssid?.trim() || null;
    if (dto.type === "wifi") {
      const bssids = [...new Set([...(dto.bssids ?? []), dto.bssid ?? ""].map(item => item.trim().toLowerCase().replace(/-/g, ":")).filter(Boolean))];
      const bssid = bssids[0] ?? null;
      if (ddnsHost && !bssid) throw new BadRequestException("Nhập BSSID hoặc chọn loại IP để chỉ dùng DDNS.");
      if (!ssid && !bssid) throw new BadRequestException("Nhập tên wifi (SSID) hoặc địa chỉ MAC của bộ phát (BSSID).");
      if (bssids.some(mac => !MAC.test(mac))) throw new BadRequestException("BSSID phải có dạng aa:bb:cc:dd:ee:ff.");
      return { ...base, ...empty, ssid, bssid, bssids };
    }
    const ipRanges = [...new Set((dto.ipRanges ?? []).map((range) => range.trim()).filter(Boolean))];
    if (!ipRanges.length && !ddnsHost) throw new BadRequestException("Nhập ít nhất một địa chỉ IP, dải IP hoặc tên miền DDNS.");
    const invalid = ipRanges.filter((range) => !parseIpRange(range));
    if (invalid.length) throw new BadRequestException(`Dải IP không hợp lệ: ${invalid.join(", ")}. Dùng dạng 113.160.12.5 hoặc 113.160.12.0/24.`);
    return { ...base, ...empty, ssid, ipRanges };
  }

  private async writeAudit(action: string, entityId: string, before: unknown, after: unknown, actorId?: string) {
    const json = (value: unknown) => (value === null ? undefined : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue));
    await this.prisma.auditLog.create({
      data: { ...this.audit.contextFields(), actorId, action, entityType: "AttendanceLocation", entityId, beforeValue: json(before), afterValue: json(after) }
    });
  }
}
