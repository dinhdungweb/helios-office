import type { Prisma } from "@prisma/client";
import { readContractSettings } from "./contract-settings";

interface Period {
  employeeId: string;
  sourceType: string;
  sourceId: string | null;
  effectiveFrom: Date;
  effectiveTo: Date | null;
}

function earliest(a: Date | null, b: Date | null) {
  return b && (!a || b < a) ? b : a;
}

// CT-16. Intersect payroll inputs with their source documents. End dates,
// including termination, are inclusive, as in contract-rules.effectiveEnd.
// Never rewrite the salary history or use today's date for historical runs.
export async function contractPayPeriods<T extends Period>(client: Prisma.TransactionClient, rows: T[], from: Date): Promise<T[]> {
  const contractIds = new Set<string>();
  const appendixIds = new Set<string>();
  const linked = rows.filter(row => row.sourceType === "contract" || row.sourceType === "appendix");
  if (!linked.length || !(await readContractSettings(client)).excludeExpiredSalary) return rows;
  for (const row of linked) {
    if (row.sourceId) (row.sourceType === "appendix" ? appendixIds : contractIds).add(row.sourceId);
  }
  const appendixFilter = { id: { in: [...appendixIds] } };
  const contracts = await client.contract.findMany({
    where: {
      employeeId: { in: [...new Set(linked.map(row => row.employeeId))] },
      status: { in: ["active", "superseded", "terminated"] },
      OR: [{ id: { in: [...contractIds] } }, { appendices: { some: appendixFilter } }]
    },
    select: {
      id: true, employeeId: true, status: true, startDate: true, endDate: true, terminatedAt: true,
      appendices: { where: appendixFilter, select: { id: true, effectiveFrom: true, effectiveTo: true } }
    }
  });
  const bounds = new Map<string, { employeeId: string; start: Date; end: Date | null }>();
  for (const contract of contracts) {
    const { employeeId, startDate: start } = contract;
    const end = earliest(contract.endDate, contract.status === "terminated" ? contract.terminatedAt : null);
    bounds.set("contract:" + contract.id, { employeeId, start, end });
    for (const appendix of contract.appendices) {
      bounds.set("appendix:" + appendix.id, {
        employeeId, start: appendix.effectiveFrom > start ? appendix.effectiveFrom : start,
        end: earliest(end, appendix.effectiveTo)
      });
    }
  }
  return rows.flatMap(row => {
    if (row.sourceType !== "contract" && row.sourceType !== "appendix") return [row];
    const source = row.sourceId && bounds.get(row.sourceType + ":" + row.sourceId);
    if (!source || source.employeeId !== row.employeeId) return [];
    const effectiveFrom = row.effectiveFrom > source.start ? row.effectiveFrom : source.start;
    const effectiveTo = earliest(row.effectiveTo, source.end);
    if (effectiveTo && (effectiveTo < from || effectiveTo < effectiveFrom)) return [];
    return [{ ...row, effectiveFrom, effectiveTo }];
  });
}
