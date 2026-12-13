import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import type { TransferContext } from "../../common/import-export/import-export.types";

const catalogFieldOptions = { department: "Phòng ban", position: "Vị trí", jobTitle: "Chức vụ" };
type CatalogField = keyof typeof catalogFieldOptions;
export type CatalogEntry = { id: string; code: string; name: string; status?: string; parentId?: string | null };
type ImportCatalog = { departments: CatalogEntry[]; positions: CatalogEntry[]; titles: CatalogEntry[] };
export type CatalogStep = {
  field: CatalogField; token: string; parent?: string | null; id: string; name: string; status?: string; create: boolean;
};

export function autoCatalogFields(raw: unknown, allowed: boolean) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.some(key => typeof key !== "string" || !Object.hasOwn(catalogFieldOptions, key)) || new Set(raw).size !== raw.length)
    throw new BadRequestException("Danh mục tự động tạo không hợp lệ.");
  if (raw.length && !allowed) throw new ForbiddenException("Cần quyền quản lý hồ sơ toàn công ty để tự tạo danh mục.");
  return raw as CatalogField[];
}

// Keep proposed names in the encrypted row only. Shared IDs let the worker
// apply any subset of valid rows without relying on the first row succeeding.
export function resolveImportCatalog(
  entries: CatalogEntry[], field: CatalogField, value: string | null, fallback: string | null | undefined,
  auto: CatalogField[], staged: Map<string, CatalogEntry>, plan: CatalogStep[]
): CatalogEntry | null {
  const label = catalogFieldOptions[field];
  if (!value) {
    if (!fallback) return null;
    const existing = entries.find(entry => entry.id === fallback);
    if (!existing) throw new ConflictException(label + " không còn khả dụng.");
    return existing;
  }
  const path = field === "department" ? value.split("||").map(part => part.trim()) : [value];
  if (path.some(part => !part) || path.length > 64) throw new BadRequestException("Phân cấp phòng ban không hợp lệ.");
  let entry: CatalogEntry | null = null;
  let parent: string | null | undefined = path.length === 1 ? undefined : null;
  for (const token of path) {
    const matches: CatalogEntry[] = planCatalogEntry(entries, token, parent);
    if (matches.length > 1) throw new BadRequestException(label + " trùng tên hoặc mã. Dùng mã danh mục duy nhất.");
    if (matches.length) {
      entry = matches[0];
      if (entry.id !== fallback && entry.status && entry.status !== "active") throw new BadRequestException(label + " không còn hoạt động.");
    } else {
      if (!auto.includes(field)) throw new BadRequestException(label + ": không tìm thấy danh mục duy nhất. Dùng mã danh mục.");
      if (token.length < 2 || token.length > 200) throw new BadRequestException(label + " mới phải có từ 2 đến 200 ký tự.");
      const key: string = JSON.stringify([field, parent ?? null, token.toLowerCase()]);
      entry = staged.get(key) ?? { id: randomUUID(), code: "", name: token, parentId: parent ?? null };
      staged.set(key, entry);
    }
    plan.push({ field, token, parent, id: entry.id, name: entry.name, status: entry.status, create: !matches.length });
    parent = entry.id;
  }
  return entry;
}

function planCatalogEntry(entries: CatalogEntry[], token: string, parent?: string | null) {
  const key = token.toLowerCase();
  return entries.filter(item => (parent === undefined || (item.parentId ?? null) === parent)
    && (item.name.toLowerCase() === key || item.code.toLowerCase() === key));
}

export async function applyCatalogPlan(
  tx: Prisma.TransactionClient, context: TransferContext, actorId: string | null, catalogs: ImportCatalog,
  plan: CatalogStep[], auto: CatalogField[]
) {
  const sources = { department: catalogs.departments, position: catalogs.positions, jobTitle: catalogs.titles };
  const pending = new Map<string, CatalogStep>();
  for (const step of plan) {
    const matches = planCatalogEntry(sources[step.field], step.token, step.parent);
    if (step.create) {
      if (!auto.includes(step.field)) throw new ForbiddenException("Không có quyền tự tạo danh mục.");
      if (!matches.length) { pending.set(step.id, step); continue; }
    } else if (matches.length === 1 && matches[0].id === step.id && matches[0].name === step.name && matches[0].status === step.status) continue;
    throw new ConflictException("Danh mục đã thay đổi. Kiểm tra lại file.");
  }
  const entity = { department: "Department", position: "JobPosition", jobTitle: "JobTitle" };
  const action = { department: "department.create", position: "job_position.create", jobTitle: "job_title.create" };
  const prefix = { department: "DEP", position: "POS", jobTitle: "TTL" };
  const sequences = new Map<CatalogField, number>();
  for (const { field, id, name, parent } of pending.values()) {
    const entries = sources[field];
    const format = new RegExp("^" + prefix[field] + "-(\\d+)$", "i");
    let next = sequences.get(field) ?? entries.reduce((max, item) => Math.max(max, Number(format.exec(item.code)?.[1] ?? 0)), 0);
    let code: string;
    do {
      if (!Number.isSafeInteger(++next)) throw new ConflictException("Không thể cấp mã danh mục.");
      code = prefix[field] + "-" + String(next).padStart(3, "0");
    } while (entries.some(item => item.name.toLowerCase() === code.toLowerCase()) ||
      plan.some(item => item.field === field && item.token.toLowerCase() === code.toLowerCase()));
    sequences.set(field, next);
    const data = { id, code, name };
    if (field === "department") await tx.department.create({ data: { ...data, parentId: parent ?? null } });
    else if (field === "position") await tx.jobPosition.create({ data });
    else await tx.jobTitle.create({ data });
    entries.push({ ...data, status: "active", parentId: parent ?? null });
    await tx.auditLog.create({ data: { actorId, actorAccountId: context.accountId, action: action[field],
      entityType: entity[field], entityId: id, afterValue: { source: "import", jobId: context.jobId!, code, parentId: parent ?? null } } });
  }
}
