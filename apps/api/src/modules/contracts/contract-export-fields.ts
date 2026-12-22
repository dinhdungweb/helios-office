import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { CellValue } from "../../common/import-export/import-export.types";
import type { PrismaService } from "../../common/prisma/prisma.service";
import { companyDay } from "../approvals/engine/company-day";

// CT-15: this is an allowlist, never a path into an arbitrary Prisma record.
const catalog = [
  ["code", "Mã HĐ", "code"], ["employee", "Nhân sự", "obj"], ["employeeId", "ID nhân sự", "char"],
  ["departmentId", "ID phòng ban", "char"], ["level", "Cấp bậc", "option"], ["hours", "Giờ làm việc", "char"],
  ["manager", "Người quản lý trực tiếp", "users"], ["employeeCode", "Mã nhân sự", "char"],
  ["fullName", "Tên nhân sự", "char"], ["contractType", "Tên hợp đồng", "option"],
  ["workMode", "Hình thức hợp đồng", "modelset"], ["department", "Phòng ban", "department"],
  ["departmentCode", "Mã phòng ban", "char"], ["company", "Công ty", "char"],
  ["position", "Vị trí", "option"], ["description", "Mô tả vị trí", "char"], ["jobTitle", "Chức vụ", "option"],
  ["workplace", "Nơi làm việc", "modelset"], ["address", "[Nơi làm việc] Số nhà", "option"],
  ["startDate", "Hiệu lực từ ngày", "date"], ["endDate", "Đến ngày", "date"], ["signer", "Người ký", "obj"],
  ["signedDate", "Ngày ký", "date"], ["terminatedAt", "Ngày thanh lý", "date"], ["reason", "Lý do thanh lý", "char"],
  ["status", "Tình trạng", "enum"], ["createdAt", "Ngày tạo", "date"], ["creator", "Người tạo", "user"],
  ["parentStart", "Ngày bắt đầu hợp đồng cha", "date"], ["parent", "Hợp đồng cha", "obj"],
  ["appendices", "Phụ lục hợp đồng", "obj"], ["employeeStatus", "Trạng thái nhân sự", "enum"],
  ["type", "Loại hợp đồng", "option"], ["departmentPath", "Phòng ban đầy đủ", "char"],
  ["note", "Mô tả", "html"], ["comments", "Thảo luận", "integer"], ["files", "Số lượng file đính kèm", "integer"],
  ["authorizationNumber", "Giấy uỷ quyền số", "char"], ["currencyCode", "Mã tiền tệ", "objects"],
  ["exchangeRate", "Tỷ giá", "objects"], ["contractTypeCode", "Mã loại hợp đồng", "char"]
] as const;
export const contractExportFields = catalog.map(([key, header, kind]) => ({ key, header, kind }));
type Key = typeof catalog[number][0];

export type ExportField = { key: string; header: string; kind: string };
const payFields = [
  { after: "hours", key: "salaryText", header: "Lương vị trí", kind: "char" },
  { after: "manager", key: "salaryRows", header: "Lương phụ cấp", kind: "rows" },
  { after: "status", key: "salaryAmount", header: "Lương vị trí", kind: "money" },
  { after: "appendices", key: "allowanceAmount", header: "Phụ cấp", kind: "money" },
  { after: "departmentPath", key: "payTotal", header: "Tổng lương và phụ cấp", kind: "money" },
  { after: "note", key: "insuranceAmount", header: "Lương đóng BHXH", kind: "money" }
];
export function isPayField(key: string) {
  return payFields.some(f => f.key === key) || /^component:[a-zA-Z0-9_-]{1,100}$/.test(key);
}

export function exportCatalog(components: { id: string; name: string }[] | null): ExportField[] {
  if (!components) return contractExportFields;
  const result: ExportField[] = [];
  for (const base of contractExportFields) {
    result.push(base);
    for (const { after, ...field } of payFields) if (after === base.key) result.push(field);
    if (base.key === "note") {
      for (const item of components) result.push({ key: "component:" + item.id, header: item.name, kind: "money" });
    }
  }
  return result;
}

export function checkedFields(input: unknown, allowed: ExportField[] = contractExportFields) {
  if (!Array.isArray(input) || !input.length || input.length > allowed.length || new Set(input).size !== input.length)
    throw new BadRequestException("Danh sách trường export không hợp lệ.");
  const index = new Map(allowed.map(field => [field.key, field]));
  return input.map(key => {
    const field = index.get(key);
    if (!field) throw new BadRequestException("Trường export không hợp lệ.");
    return field;
  });
}

export function parseContractFields(input: unknown) {
  if (input === undefined) return {};
  let keys: unknown;
  if (typeof input === "string" && input.length <= 65536) {
    try { keys = JSON.parse(input); } catch { /* rejected below */ }
  }
  // Only accept syntactically valid IDs. Resolve them against the live catalog before enqueue and generation.
  if (!Array.isArray(keys) || !keys.length || keys.length > 1000 || new Set(keys).size !== keys.length ||
      !keys.every(k => typeof k === "string" && (isPayField(k) || contractExportFields.some(f => f.key === k))))
    throw new BadRequestException("Danh sách trường export không hợp lệ.");
  return { fields: keys as string[] };
}

const modes: Record<string, string> = {
  fulltime: "Toàn thời gian", parttime: "Bán thời gian", collaborator: "Cộng tác viên", expert: "Chuyên gia",
  shift: "Theo ca", product: "Khoán sản phẩm", task: "Khoán công việc", remote: "Làm việc từ xa", hybrid: "Kết hợp"
};
const reasons: Record<string, string> = {
  resignation: "Thôi việc", new_contract: "Ký hợp đồng mới", termination_decision: "Quyết định chấm dứt HĐLĐ"
};
const states = { active: "Đang làm việc", onboarding: "Đang tiếp nhận", offboarding: "Đang nghỉ việc", resigned: "Đã nghỉ việc" };

export const extraSelect = {
  employeeId: true, signerId: true, createdById: true, positionId: true, jobTitleId: true, jobLevelId: true,
  workplaceId: true, workMode: true, workingHours: true, terminationReason: true, note: true, renewedFromId: true,
  authorizationNumber: true, currencyCode: true, exchangeRate: true,
  appendices: { select: { code: true }, orderBy: { effectiveFrom: "asc" } }, _count: { select: { comments: true } },
  employee: { select: {
    fullName: true, code: true, status: true, legalEntity: true, manager: { select: { fullName: true } },
    department: { select: { id: true, name: true, code: true } }, positionId: true, jobTitleId: true
  } }
} satisfies Prisma.ContractSelect;

type Row = Prisma.ContractGetPayload<{ select: typeof extraSelect & { id: true; departmentId: true; terminatedAt: true } }>;
const unique = (ids: (string | null)[]) => [...new Set(ids.filter((id): id is string => !!id))];
function index<T extends { id: string }>(rows: T[]) {
  return new Map(rows.map(row => [row.id, row]));
}

export async function extraValues(prisma: PrismaService, rows: Row[], fields: string[], employee: Prisma.EmployeeWhereInput) {
  const wants = (...keys: Key[]) => keys.some(key => fields.includes(key));
  const ids = rows.map(row => row.id);
  const [people, levels, positions, titles, workplaces, parents, departments, counts, authors] = await Promise.all([
    wants("signer", "creator") ? prisma.employee.findMany({
      where: { id: { in: unique(rows.flatMap(r => [r.signerId, r.createdById])) } }, select: { id: true, fullName: true }
    }).then(index) : null,
    wants("level") ? prisma.jobLevel.findMany({ where: { id: { in: unique(rows.map(r => r.jobLevelId)) } }, select: { id: true, name: true } }).then(index) : null,
    wants("position", "description") ? prisma.jobPosition.findMany({
      where: { id: { in: unique(rows.map(r => r.positionId ?? r.employee.positionId)) } }, select: { id: true, name: true, description: true }
    }).then(index) : null,
    wants("jobTitle") ? prisma.jobTitle.findMany({ where: { id: { in: unique(rows.map(r => r.jobTitleId ?? r.employee.jobTitleId)) } }, select: { id: true, name: true } }).then(index) : null,
    wants("workplace", "address") ? prisma.workplace.findMany({
      where: { id: { in: unique(rows.map(r => r.workplaceId)) } }, select: { id: true, name: true, addressLine: true }
    }).then(index) : null,
    wants("parent", "parentStart") ? prisma.contract.findMany({
      where: { employee, id: { in: unique(rows.map(r => r.renewedFromId)) } }, select: { id: true, code: true, startDate: true }
    }).then(index) : null,
    wants("departmentPath") ? prisma.department.findMany({ select: { id: true, name: true, parentId: true } }).then(index) : null,
    wants("files") ? prisma.storedFile.groupBy({
      by: ["ownerId"], where: { ownerId: { in: ids }, purpose: { in: ["contract_scan", "contract_generated"] }, status: "ready" }, _count: { _all: true }
    }) : [],
    wants("creator") ? prisma.auditLog.findMany({
      where: { entityType: "Contract", entityId: { in: ids }, action: { in: ["contract.create", "contract.import"] } },
      orderBy: { createdAt: "desc" }, select: { entityId: true, actorAccount: { select: { displayName: true } } }
    }) : []
  ]);
  const files = new Map(counts.map(c => [c.ownerId, c._count._all]));
  const creators = new Map(authors.map(e => [e.entityId, e.actorAccount?.displayName]));
  return (r: Row, departmentCode?: string): Partial<Record<Key, CellValue | undefined>> => {
    const departmentId = r.departmentId ?? r.employee.department.id;
    let unit = departments?.get(departmentId);
    const seen = new Set<string>();
    const path: string[] = [];
    while (unit && !seen.has(unit.id)) {
      seen.add(unit.id);
      path.unshift(unit.name);
      unit = departments?.get(unit.parentId ?? "");
    }
    const position = positions?.get(r.positionId ?? r.employee.positionId ?? "");
    const place = workplaces?.get(r.workplaceId ?? "");
    const parent = parents?.get(r.renewedFromId ?? "");
    return {
      employee: r.employee.fullName, employeeId: r.employeeId, departmentId, departmentCode: departmentCode ?? r.employee.department.code,
      level: levels?.get(r.jobLevelId ?? "")?.name, hours: r.workingHours, manager: r.employee.manager?.fullName,
      workMode: modes[r.workMode ?? ""] ?? r.workMode, company: r.employee.legalEntity,
      position: position?.name, description: position?.description, jobTitle: titles?.get(r.jobTitleId ?? r.employee.jobTitleId ?? "")?.name,
      workplace: place?.name, address: place?.addressLine, signer: people?.get(r.signerId ?? "")?.fullName,
      terminatedAt: r.terminatedAt, reason: reasons[r.terminationReason ?? ""] ?? r.terminationReason,
      creator: people?.get(r.createdById ?? "")?.fullName ?? creators.get(r.id),
      parentStart: parent?.startDate, parent: parent?.code, appendices: r.appendices.map(a => a.code).join(", "),
      employeeStatus: states[r.employee.status], departmentPath: path.join(" / "), note: r.note,
      comments: r._count.comments, files: files.get(r.id) ?? 0, authorizationNumber: r.authorizationNumber,
      currencyCode: r.currencyCode, exchangeRate: r.exchangeRate
    };
  };
}

export function projectFields(fields: ExportField[], rows: Record<string, CellValue | undefined>[]) {
  return rows.map(row => Object.fromEntries(fields.map(({ key }) => {
    const value = row[key];
    if (!(value instanceof Date)) return [key, value ?? null] as const;
    const day = key === "createdAt" ? companyDay(value) : value;
    return [key, day.toISOString().slice(0, 10).split("-").reverse().join("/")] as const;
  })));
}
