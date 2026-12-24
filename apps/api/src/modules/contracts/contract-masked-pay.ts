import { appendixPeriodIds } from "./appendix-rules";
import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { CellValue } from "../../common/import-export/import-export.types";
import { companyDay } from "../approvals/engine/company-day";
import { isPayField } from "./contract-export-fields";

type Source = {
  id: string;
  employeeId: string;
  startDate: Date;
  basicSalary: string | null;
  insuranceSalary: string | null;
  allowances: unknown;
  appendices: { id: string; salaryProfileId: string | null; changes?: Prisma.JsonValue }[];
};
type Period = { effectiveFrom: Date; names: string[]; appendixId?: string; allowanceNames?: string[] };

// Call only with contracts already in the reader's scope. No amounts, grade values or
// free-text salary notes belong in the response, even in hidden fields.
export async function maskedPeriods(db: PrismaService, contracts: Source[]) {
  const result = new Map<string, Period[]>();
  if (!contracts.length) return result;
  const owners = new Map(contracts.map(c => [c.id, c]));
  const appendices = new Map(contracts.flatMap(c => c.appendices.map(a => [a.id, { c, profiles: appendixPeriodIds(a) }] as const)));
  const profiles = await db.salaryProfile.findMany({
    where: { OR: [
      { sourceType: "contract", sourceId: { in: [...owners.keys()] } },
      { sourceType: "appendix", id: { in: [...appendices.values()].flatMap(a => a.profiles) } }
    ] },
    select: {
      id: true, employeeId: true, sourceType: true, sourceId: true, effectiveFrom: true, effectiveTo: true,
      lines: { select: { component: { select: { name: true, kind: true } } },
        orderBy: [{ component: { kind: "desc" } }, { component: { catalogNumber: "asc" } }] }
    },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }]
  });
  for (const p of profiles) {
    if (!p.sourceId || (p.effectiveTo && p.effectiveTo < p.effectiveFrom)) continue;
    const link = appendices.get(p.sourceId);
    const owner = p.sourceType === "contract" ? owners.get(p.sourceId)
      : p.sourceType === "appendix" && link && link.profiles.includes(p.id) ? link.c : undefined;
    if (!owner || owner.employeeId !== p.employeeId) continue;
    const list = result.get(owner.id) ?? [];
    list.push({
      ...(p.sourceType === "appendix" ? {
        appendixId: p.sourceId,
        allowanceNames: p.lines.filter(l => l.component.kind === "allowance").map(l => l.component.name)
      } : {}),
      effectiveFrom: p.effectiveFrom,
      names: p.lines.map(l => l.component.name)
    });
    result.set(owner.id, list);
  }
  for (const c of contracts) {
    if (result.has(c.id)) continue;
    // Older contracts may only have an encrypted snapshot. Never decrypt it here.
    const names = c.basicSalary ? ["Lương cơ bản"] : [];
    if (Array.isArray(c.allowances)) {
      for (const a of c.allowances) if (typeof a?.name === "string") names.push(a.name);
    }
    if (c.insuranceSalary) names.push("Lương đóng BHXH");
    if (names.length) result.set(c.id, [{ effectiveFrom: c.startDate, names }]);
  }
  return result;
}

export async function maskedExport(db: PrismaService, ids: string[], fields: string[], employee: Prisma.EmployeeWhereInput) {
  const result = new Map<string, Record<string, CellValue>>();
  const mask = "******";
  const money = Object.fromEntries(fields.filter(isPayField).map(key => [key, mask]));
  const details = fields.includes("salaryText") || fields.includes("salaryRows");
  const today = companyDay();
  for (let i = 0; i < ids.length; i += 500) {
    const batch = ids.slice(i, i + 500);
    const periods = details ? await maskedPeriods(db, await db.contract.findMany({
      where: { id: { in: batch }, employee },
      select: { id: true, employeeId: true, startDate: true, basicSalary: true, insuranceSalary: true, allowances: true,
        appendices: { select: { id: true, salaryProfileId: true, changes: true } } }
    })) : null;
    for (const id of batch) {
      const history = periods?.get(id)?.sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime());
      const period = history?.find(p => p.effectiveFrom <= today) ?? history?.at(-1);
      const detail = (prefix: string) => {
        if (!period?.names.length) return null;
        const date = period.effectiveFrom.toISOString().slice(0, 10).split("-").reverse().join("/");
        return ["Từ ngày " + date, ...period.names.map(name => prefix + name + " : " + mask)].join("\n");
      };
      result.set(id, { ...money, salaryText: detail(""), salaryRows: detail(" - ") });
    }
  }
  return result;
}
