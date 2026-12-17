import type { Prisma } from "@prisma/client";

type SortQuery = { sort?: string; order?: "asc" | "desc" };
type Person = { id: string; code: string; fullName: string; department: { name: string } | null; position?: { name: string } | null };

// Only the four meal headers opt in. Keep other board and payroll queries unchanged.
export function mealOrderBy({ sort, order = "asc" }: SortQuery): Prisma.EmployeeOrderByWithRelationInput[] | undefined {
  const tie = [{ code: "asc" }, { id: "asc" }] as const;
  switch (sort) {
    case "mealCode": return [{ code: order }, { id: "asc" }];
    case "mealName": return [{ fullName: order }, ...tie];
    case "mealDepartment": return [{ department: { name: order } }, ...tie];
    case "mealPosition": return [{ position: { name: order } }, ...tie];
    default: return undefined;
  }
}

// A locked board must use the saved labels. Keep all segments on the same page.
export function lockedMealOrder(ids: string[], rows: { employee: Person }[], query: SortQuery) {
  if (!mealOrderBy(query)) return ids;
  const people = new Map<string, Person>();
  for (const { employee } of rows) if (!people.has(employee.id)) people.set(employee.id, employee);
  const key = (p: Person) => {
    switch (query.sort) {
      case "mealName": return p.fullName;
      case "mealDepartment": return p.department?.name;
      case "mealPosition": return p.position?.name;
      default: return p.code;
    }
  };
  const collator = new Intl.Collator("vi");
  return [...ids].sort((a, b) => {
    const left = people.get(a), right = people.get(b);
    if (!left || !right) return Number(!!right) - Number(!!left);
    const x = key(left), y = key(right);
    const comparison = x == null || y == null ? Number(x == null) - Number(y == null) : collator.compare(x, y);
    return comparison * (query.order === "desc" ? -1 : 1) || collator.compare(left.code, right.code) || collator.compare(a, b);
  });
}
