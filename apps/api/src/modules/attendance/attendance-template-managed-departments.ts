import type {PrismaService} from "../../common/prisma/prisma.service";

type Department = {id:string;name:string;parentId:string|null};
export type ManagedDepartmentPath = {ids:string[];labels:Record<string,string>};

// Trial's field matches membership in the selected organizational unit and
// its descendants. It does not require a linked account or a department head.
// Read only the candidate employees' ancestor chains, never unrelated units.
export async function loadTemplateManagedDepartments(prisma:PrismaService,departmentIds:string[]){
  const starts=[...new Set(departmentIds.filter(id=>typeof id==="string"&&id.length>0))];
  const departments=new Map<string,Department>(),seen=new Set<string>();
  let pending=starts;
  while(pending.length){
    const ids=[...new Set(pending)].filter(id=>!seen.has(id));
    if(!ids.length)break;
    ids.forEach(id=>seen.add(id));
    const rows=await prisma.department.findMany({where:{id:{in:ids}},select:{id:true,name:true,parentId:true}});
    rows.forEach(row=>departments.set(row.id,row));
    pending=rows.flatMap(row=>row.parentId?[row.parentId]:[]);
  }
  return new Map(starts.map(id=>{
    const path:ManagedDepartmentPath={ids:[],labels:{}},visited=new Set<string>();
    let node=departments.get(id);
    while(node&&!visited.has(node.id)){
      visited.add(node.id);path.ids.push(node.id);path.labels[node.id]=node.name;
      node=node.parentId?departments.get(node.parentId):undefined;
    }
    return [id,path] as const;
  }));
}
