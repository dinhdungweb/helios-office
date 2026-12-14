import {resolveRelativeViewer} from "./attendance-template-viewer-labels";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";

type Named = { id: string; name: string };
type Catalogs = { departments: Named[]; positions: Named[]; jobTitles: Named[] };
type MembershipSource = {status:string;archivedAt?:Date|null};
type Viewer = {
  department: MembershipSource | null;
  position: MembershipSource | null;
  jobTitle: MembershipSource | null;
  departmentId: string;
  positionId: string | null;
  jobTitleId: string | null;
  status: string;
  userAccount: { id: string; accountStatus: string; permissionGroup: (MembershipSource & {id:string}) | null } | null;
};

// Store the selected group, never an enumeration of employees at save time.
// The namespace cannot overlap employee UUIDs. Existing direct grants are unchanged.
export function viewerGroupCatalog(catalogs: Catalogs, roles: Named[]) {
  const groups = [
    ["department", "Phòng ban", catalogs.departments],
    ["position", "Vị trí", catalogs.positions],
    ["jobTitle", "Chức vụ", catalogs.jobTitles],
    ["permission", "Quyền", roles]
  ] as const;
  return groups.flatMap(([kind, category, items]) =>
    items.map(item => ({ id: "@" + kind + ":" + item.id, category, name: item.name })));
}

// Resolve a saved pair against the caller's catalog instead of precomputing
// the Cartesian product or trusting a client-supplied group name.
export function positionAtDepartment(id:string, groups:ReturnType<typeof viewerGroupCatalog>){
  const parts=id.split(":");
  if(parts[0]!=="@positionAt")return resolveRelativeViewer(id,groups);
  if(parts.length!==3)return null;
  const position=groups.find(group=>group.id==="@position:"+parts[1]);
  const department=groups.find(group=>group.id==="@department:"+parts[2]);
  if(!position || !department)return null;
  return {id,category:"Vị trí tại phòng ban",name:position.name+" - "+department.name};
}

export async function viewerRoles(prisma: PrismaService, user: AuthenticatedUser) {
  if (user.account?.adminRole !== "system_admin") return [];
  return prisma.permissionGroup.findMany({ where: { status: "active", archivedAt: null },
    select: { id: true, name: true }, orderBy: { name: "asc" } });
}

const state = {select:{status:true,archivedAt:true}} as const;
export const viewerMembershipSelect = {
  department:state,position:state,jobTitle:state,
  departmentId: true, positionId: true, jobTitleId: true, status: true,
  userAccount: { select: { id: true, accountStatus: true, permissionGroup: { select: { id: true, status: true, archivedAt:true } } } }
} as const;

export function membershipKeys(person: Viewer | null, accountId: string) {
  const account = person?.userAccount;
  if (!person || person.status === "resigned" || !account || account.id !== accountId || account.accountStatus !== "active") return [];
  const active=(source:MembershipSource|null)=>source?.status==="active"&&!source.archivedAt;
  const department=active(person.department);
  const position=person.positionId && active(person.position);
  return [
    ...(department ? ["@department:" + person.departmentId] : []),
    ...(position ? ["@position:" + person.positionId] : []),
    ...(position && department ? ["@positionAt:"+person.positionId+":"+person.departmentId] : []),
    ...(person.jobTitleId && active(person.jobTitle) ? ["@jobTitle:" + person.jobTitleId] : []),
    ...(account.permissionGroup && active(account.permissionGroup) ? ["@permission:" + account.permissionGroup.id] : [])
  ];
}

export async function currentViewerGroups(prisma: Pick<PrismaService, "employee">, user: AuthenticatedUser) {
  const account = user.account;
  if (!account?.employeeId || account.accountStatus !== "active" || account.adminRole === "system_admin") return [];
  const person = await prisma.employee.findUnique({ where: {id: account.employeeId}, select: viewerMembershipSelect });
  return membershipKeys(person, account.id);
}
