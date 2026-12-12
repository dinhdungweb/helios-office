import type {PrismaService} from "../../common/prisma/prisma.service";

type Reference = {id: string; name: string};
type Person = {department: Reference; position: Reference | null; jobTitle: Reference | null};
export async function loadTemplateCatalogs(prisma: PrismaService, companyScope: boolean, people: Person[]) {
  const minimumWageRegions=await prisma.employeeMinimumWageRegion.findMany({select:{id:true,name:true},orderBy:[{createdAt:"asc"},{id:"asc"}]});
  if (companyScope) {
    const [departments, positions, jobTitles] = await Promise.all([
      prisma.department.findMany({select: {id: true, name: true}, orderBy: {name: "asc"}}),
      prisma.jobPosition.findMany({select: {id: true, name: true}, orderBy: {name: "asc"}}),
      prisma.jobTitle.findMany({select: {id: true, name: true}, orderBy: {name: "asc"}})
    ]);
    return {departments, positions, jobTitles,minimumWageRegions};
  }
  // Restricted managers retain only the references of staff they may manage.
  // A company manager can configure a currently empty group before a transfer.
  const unique = (key: keyof Person) => [...new Map(people.flatMap(person => person[key] ? [[person[key]!.id, person[key]!] as const] : [])).values()].sort((a, b) => a.name.localeCompare(b.name, "vi"));
  return {departments: unique("department"), positions: unique("position"), jobTitles: unique("jobTitle"),minimumWageRegions};
}
