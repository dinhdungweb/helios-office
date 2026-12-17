import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { SplitChange } from "./attendance-timesheet.service";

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

// Apply current permissions first, then match the labels frozen on each segment.
export function visibleMealRows<T extends { employee: { id: string; department?: {id: string} | null; position?: {id: string} | null } }>(
  items: readonly T[], visible: ReadonlySet<string>, query: { departmentId?: string; positionId?: string }
): T[] {
  return items.filter(({employee}) => visible.has(employee.id) && matchesMealFilter(employee,query));
}

type Organization = { department?: {id: string} | null; position?: {id: string} | null };
type MealFilter = {departmentId?: string; positionId?: string};

export function matchesMealFilter(employee: Organization, query: MealFilter) {
  return (!query.departmentId || employee.department?.id === query.departmentId)
    && (!query.positionId || employee.position?.id === query.positionId);
}

// Count people, not segments. Only people with history need reconstructed labels.
// The outer AND always applies the original scope, tab, membership and search.
export async function mealOrganizationScope(
  prisma: PrismaService, base: Prisma.EmployeeWhereInput, query: MealFilter, from: string,
  states?: (person: {department: {id:string; name:string}; position: {id:string; name:string}|null;
    startDate: Date; endDate: Date|null}, changes: SplitChange[]) => Organization[]
): Promise<Prisma.EmployeeWhereInput> {
  if (!query.departmentId && !query.positionId) return base;
  const current: Prisma.EmployeeWhereInput = {
    ...(query.departmentId ? {departmentId:query.departmentId} : {}),
    ...(query.positionId ? {positionId:query.positionId} : {})
  };
  if (!states) return {AND:[base,current]};
  const changed = {effectiveDate:{gt:new Date(from)}};
  const ref = {select:{id:true,name:true}} as const;
  const people = await prisma.employee.findMany({
    where:{AND:[base,{workHistory:{some:changed}}]},
    select:{id:true,department:ref,position:ref,startDate:true,endDate:true,
      workHistory:{where:changed,orderBy:[{effectiveDate:"asc"},{createdAt:"asc"}],
        select:{kind:true,effectiveDate:true,before:true,after:true}}}
  });
  const matching = people.filter(person => states(person, person.workHistory.map(row => ({
    date:row.effectiveDate.toISOString().slice(0,10), kind:row.kind,
    before:row.before as SplitChange["before"], after:row.after as SplitChange["after"]
  }))).some(label=>matchesMealFilter(label,query)));
  return {AND:[base,{OR:[
    {...current,id:{notIn:people.map(person=>person.id)}},
    {id:{in:matching.map(person=>person.id)}}
  ]}]};
}
