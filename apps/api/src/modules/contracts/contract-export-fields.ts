import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { CellValue } from "../../common/import-export/import-export.types";
import type { PrismaService } from "../../common/prisma/prisma.service";
import { companyDay } from "../approvals/engine/company-day";

// CT-15: this is an allowlist, never a path into an arbitrary Prisma record.
const catalog = [
  ["code", "Mã HĐ", "code"], ["employee", "Nhân sự", "obj"], ["employeeId", "ID nhân sự", "char"],
  ["departmentId", "ID phòng ban", "char"], ["level", "Cấp bậc", "option"], ["hours", "Giờ làm việc", "char"],
  ["account", "Tài khoản 1Office", "user"], ["manager", "Người quản lý trực tiếp", "users"],
  ["departmentHead", "Người quản lý trực tiếp", "users"], ["employeeCode", "Mã nhân sự", "char"],
  ["fullName", "Tên nhân sự", "char"], ["experience", "Năm kinh nghiệm của nhân sự", "char"], ["contractType", "Tên hợp đồng", "option"],
  ["workMode", "Hình thức hợp đồng", "modelset"], ["department", "Phòng ban", "department"],
  ["departmentCode", "Mã phòng ban", "char"], ["branch", "Chi nhánh", "char"], ["branchCode", "Mã chi nhánh", "char"],
  ["company", "Công ty", "char"], ["representative", "Người đại diện pháp luật", "char"],
  ["representativeTitle", "Chức vụ người đại diện pháp luật", "char"], ["phone", "Số điện thoại", "char"],
  ["fax", "Fax", "char"], ["companyCode", "Mã công ty", "char"], ["division", "Khối", "char"], ["divisionCode", "Mã khối", "char"],
  ["position", "Vị trí", "option"], ["description", "Mô tả vị trí", "char"], ["jobTitle", "Chức vụ", "option"],
  ["jobTitleName", "Tên chức vụ", "char"], ["workplace", "Nơi làm việc", "modelset"], ["address", "[Nơi làm việc] Số nhà", "option"],
  ["area", "[Nơi làm việc] Xã phường, Quận huyện, Tỉnh", "char"],
  ["startDate", "Hiệu lực từ ngày", "date"], ["endDate", "Đến ngày", "date"], ["signer", "Người ký", "obj"],
  ["signedDate", "Ngày ký", "date"], ["terminatedAt", "Ngày thanh lý", "date"], ["reason", "Lý do thanh lý", "char"],
  ["resignationReason", "Lý do thôi việc", "char"], ["status", "Tình trạng", "enum"], ["createdAt", "Ngày tạo", "date"], ["creator", "Người tạo", "user"],
  ["parentStart", "Ngày bắt đầu hợp đồng cha", "date"], ["parent", "Hợp đồng cha", "obj"],
  ["appendices", "Phụ lục hợp đồng", "obj"], ["employeeStatus", "Trạng thái nhân sự", "enum"],
  ["appendixType", "Phụ lục hợp đồng", "option"], ["type", "Loại hợp đồng", "option"],
  ["current", "Hợp đồng hiện tại của nhân sự", "option"], ["digital", "Ký số", "option"],
  ["digitalStatus", "Đã tạo ký số", "option"], ["signatureState", "Trạng thái chữ ký số", "option"],
  ["signingProfile", "Trạng thái hồ sơ ký", "option"], ["signedAt", "Ngày hoàn tất ký số", "date"],
  ["departmentPath", "Phòng ban đầy đủ", "char"], ["approvalStep", "Bước duyệt", "char"], ["approvalDeadline", "Thời hạn duyệt", "date"],
  ["note", "Mô tả", "html"], ["comments", "Thảo luận", "integer"], ["files", "Số lượng file đính kèm", "integer"],
  ["authorizationNumber", "Giấy uỷ quyền số", "char"], ["currencyCode", "Mã tiền tệ", "objects"],
  ["exchangeRate", "Tỷ giá", "objects"], ["contractTypeCode", "Mã loại hợp đồng", "char"]
] as const;
export const contractExportFields = catalog.map(([key, header, kind]) => ({ key, header, kind }));
type Key = typeof catalog[number][0];

export type ExportField = { key: string; header: string; kind: string };
const payFields = [
  { after: "hours", key: "salaryText", header: "Lương vị trí", kind: "char" },
  { after: "departmentHead", key: "salaryRows", header: "Lương phụ cấp", kind: "rows" },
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
    fullName: true, code: true, status: true, legalEntity: true, startDate: true, endDate: true,
    userAccount: { select: { displayName: true } }, isDigitalContract: true, signatureState: true, manager: { select: { fullName: true } },
    department: { select: { id: true, name: true, code: true } }, positionId: true, jobTitleId: true
  } }
} satisfies Prisma.ContractSelect;

type Row = Prisma.ContractGetPayload<{ select: typeof extraSelect & { code: true; id: true; departmentId: true; terminatedAt: true } }>;
const unique = (ids: (string | null)[]) => [...new Set(ids.filter((id): id is string => !!id))];
function index<T extends { id: string }>(rows: T[]) {
  return new Map(rows.map(row => [row.id, row]));
}

export async function extraValues(prisma: PrismaService, rows: Row[], fields: string[], employee: Prisma.EmployeeWhereInput) {
  const wants = (...keys: Key[]) => keys.some(key => fields.includes(key));
  const ids = rows.map(row => row.id);
  const [people, levels, positions, titles, workplaces, parents, departments, counts, authors, company] = await Promise.all([
    wants("signer", "creator") ? prisma.employee.findMany({
      where: { id: { in: unique(rows.flatMap(r => [r.signerId, r.createdById])) } }, select: { id: true, fullName: true }
    }).then(index) : null,
    wants("level") ? prisma.jobLevel.findMany({ where: { id: { in: unique(rows.map(r => r.jobLevelId)) } }, select: { id: true, name: true } }).then(index) : null,
    wants("position", "description") ? prisma.jobPosition.findMany({
      where: { id: { in: unique(rows.map(r => r.positionId ?? r.employee.positionId)) } }, select: { id: true, name: true, description: true }
    }).then(index) : null,
    wants("jobTitle", "jobTitleName") ? prisma.jobTitle.findMany({ where: { id: { in: unique(rows.map(r => r.jobTitleId ?? r.employee.jobTitleId)) } }, select: { id: true, name: true } }).then(index) : null,
    wants("workplace", "address", "area") ? prisma.workplace.findMany({
      where: { id: { in: unique(rows.map(r => r.workplaceId)) } }, select: { id: true, name: true, addressLine: true, administrativeArea: true }
    }).then(index) : null,
    wants("parent", "parentStart") ? prisma.contract.findMany({
      where: { employee, id: { in: unique(rows.map(r => r.renewedFromId)) } }, select: { id: true, code: true, startDate: true }
    }).then(index) : null,
    wants("departmentPath", "departmentHead", "companyCode", "company", "branch", "branchCode", "division", "divisionCode")
      ? prisma.department.findMany({ select: { id: true, name: true, parentId: true, code: true, departmentType: true,
          permissionStructure: true, headId: true } }).then(index) : null,
    wants("files") ? prisma.storedFile.groupBy({
      by: ["ownerId"], where: { ownerId: { in: ids }, purpose: { in: ["contract_scan", "contract_generated"] }, status: "ready" }, _count: { _all: true }
    }) : [],
    wants("creator") ? prisma.auditLog.findMany({
      where: { entityType: "Contract", entityId: { in: ids }, action: { in: ["contract.create", "contract.import"] } },
      orderBy: { createdAt: "desc" }, select: { entityId: true, actorAccount: { select: { displayName: true } } }
    }) : [],
    wants("representative", "representativeTitle", "phone", "fax")
      ? prisma.adminSetting.findUnique({ where: { key: "company-info" }, select: { payload: true } }) : null
  ]);
  // Never copy arbitrary company settings or personal contact fields into a contract file.
  const info = (section: string, id: string) => {
    const payload = company?.payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
    const list = payload[section];
    if (!Array.isArray(list)) return null;
    for (const item of list) {
      if (item && typeof item === "object" && !Array.isArray(item) && item.id === id && typeof item.value === "string")
        return item.value;
    }
    return null;
  };
  const representative = info("legalRepresentative", "representative-name");
  const representativeTitle = info("legalRepresentative", "representative-title");
  const phone = info("contactInfo", "hotline");
  const fax = info("contactInfo", "fax");
  // Imported appendix rows can also exist as separate contracts. A suffix alone is not proof
  // of a link. Check the actual appendix, parent scope and employee before exporting its parent.
  const links = wants("parent", "parentStart", "appendixType", "type") && rows.length
    ? await prisma.contractAppendix.findMany({
        where: { code: { in: unique(rows.map(r => r.code)) }, contract: { employee } },
        select: { code: true, contract: { select: { id: true, employeeId: true, code: true, startDate: true, endDate: true } } }
      }) : [];
  const parentByCode = new Map(links.map(a => [a.code, a.contract]));
  const headIds = wants("departmentHead") ? unique(rows.map(r =>
    departments?.get(r.departmentId ?? r.employee.department.id)?.headId ?? null)) : [];
  const heads = headIds.length ? await prisma.employee.findMany({
    where: { AND: [employee, { id: { in: headIds } }] }, select: { id: true, fullName: true }
  }).then(index) : null;
  const today = companyDay();
  const files = new Map(counts.map(c => [c.ownerId, c._count._all]));
  const creators = new Map(authors.map(e => [e.entityId, e.actorAccount?.displayName]));
  return (r: Row, departmentCode?: string): Partial<Record<Key, CellValue | undefined>> => {
    const departmentId = r.departmentId ?? r.employee.department.id;
    let unit = departments?.get(departmentId);
    const seen = new Set<string>();
    const path: string[] = [];
    const departmentHead = heads?.get(unit?.headId ?? "")?.fullName;
    let branch, branchCode, division, divisionCode, companyName, companyCode;
    while (unit && !seen.has(unit.id)) {
      seen.add(unit.id);
      path.unshift(unit.name);
      if (!branch && (unit.permissionStructure === "branch" || /^(branch|chi nhánh)$/iu.test(unit.departmentType ?? ""))) {
        branch = unit.name;
        branchCode = unit.code;
      }
      if (!division && /^(division|block|khối)$/iu.test(unit.departmentType ?? "")) {
        division = unit.name;
        divisionCode = unit.code;
      }
      if (unit.permissionStructure === "company") {
        companyName = unit.name;
        companyCode = unit.code;
      }
      unit = departments?.get(unit.parentId ?? "");
    }
    const position = positions?.get(r.positionId ?? r.employee.positionId ?? "");
    const place = workplaces?.get(r.workplaceId ?? "");
    const candidate = parentByCode.get(r.code ?? "");
    const linked = candidate && candidate.employeeId === r.employeeId && candidate.id !== r.id ? candidate : null;
    const parent = linked ?? parents?.get(r.renewedFromId ?? "");
    const jobTitle = titles?.get(r.jobTitleId ?? r.employee.jobTitleId ?? "")?.name;
    const until = r.employee.endDate && r.employee.endDate < today ? r.employee.endDate : today;
    const experience = r.employee.startDate
      ? String(Math.max(0, Math.round((until.getTime() - r.employee.startDate.getTime()) / 31557600000))) : null;
    return {
      employee: r.employee.fullName, employeeId: r.employeeId, departmentId, departmentCode: departmentCode ?? r.employee.department.code,
      level: levels?.get(r.jobLevelId ?? "")?.name, hours: r.workingHours, manager: r.employee.manager?.fullName,
      account: r.employee.userAccount?.displayName, departmentHead, experience, branch, branchCode,
      company: r.employee.legalEntity ?? companyName, companyCode, division, divisionCode,
      representative, representativeTitle, phone, fax, area: place?.administrativeArea,
      workMode: modes[r.workMode ?? ""] ?? r.workMode,
      // Committed contracts have no pending approval step. Digital signing is not connected.
      digital: r.employee.isDigitalContract ? "Có" : "Không", digitalStatus: "Chưa tạo",
      signatureState: r.employee.signatureState === "active" ? "Kích hoạt" : "Chưa kích hoạt",
      signingProfile: "Không xác định", signedAt: null, approvalStep: null, approvalDeadline: null,
      ...(linked ? {
        appendixType: "Phụ lục hợp đồng",
        type: linked.endDate ? "Hợp đồng xác định thời hạn" : "Hợp đồng không xác định thời hạn"
      } : {}),
      resignationReason: r.terminationReason === "resignation" ? "Thôi việc" : null,
      position: position?.name, description: position?.description, jobTitle, jobTitleName: jobTitle,
      workplace: place?.name, address: place?.addressLine, signer: people?.get(r.signerId ?? "")?.fullName,
      terminatedAt: r.terminatedAt, reason: reasons[r.terminationReason ?? ""] ?? r.terminationReason ?? "-",
      creator: people?.get(r.createdById ?? "")?.fullName ?? creators.get(r.id),
      parentStart: parent?.startDate, parent: parent?.code, appendices: r.appendices.map(a => a.code).join(", "),
      employeeStatus: states[r.employee.status], departmentPath: path.join(" / "), note: r.note,
      comments: r._count.comments || null, files: files.get(r.id) ?? 0, authorizationNumber: r.authorizationNumber,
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
