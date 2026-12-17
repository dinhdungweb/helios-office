import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";

// Trial orders QA_AT26_ before QA_AT2627. Database byte ordering varies with
// deployment locale. Keep the database's department order, then collate codes
// before slicing so a department straddling two pages doesn't change ordinals.
const codes = new Intl.Collator("vi");

export async function overtimeReportPage(
  db: Pick<PrismaService, "employee">,
  where: Prisma.EmployeeWhereInput,
  page: number,
  limit: number
) {
  const keys = await db.employee.findMany({
    where,
    select: { id: true, code: true, departmentId: true },
    orderBy: [{ department: { name: "asc" } }, { departmentId: "asc" }]
  });
  const order = new Map<string, number>();
  for (const row of keys) {
    if (!order.has(row.departmentId)) order.set(row.departmentId, order.size);
  }
  keys.sort((a,b) => order.get(a.departmentId)! - order.get(b.departmentId)!
    || codes.compare(a.code, b.code) || a.id.localeCompare(b.id));
  const start = (page - 1) * limit;
  const ids = keys.slice(start, start + limit).map(row => row.id);
  return { ids, total: keys.length };
}
