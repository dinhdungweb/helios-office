import type { PrismaService } from "../../common/prisma/prisma.service";

export type ContractTypeReference = { type?: string; contractType?: { name: string } | null };

// Older contracts only store the catalog code. Resolve labels for visible rows in
// one query, without turning a display match into a link or changing contract terms.
export async function legacyContractTypeNames(db: PrismaService, rows: readonly ContractTypeReference[]) {
  const codes = new Set<string>();
  for (const row of rows) {
    if (!row.contractType && row.type) codes.add(row.type);
  }
  if (!codes.size) return new Map<string, string>();
  const types = await db.contractType.findMany({
    where: { code: { in: [...codes] } },
    select: { code: true, name: true }
  });
  return new Map(types.map(({ code, name }) => [code, name]));
}
