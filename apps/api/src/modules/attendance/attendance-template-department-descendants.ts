import type {PrismaService} from "../../common/prisma/prisma.service";
import {validTemplateFilter,type TemplateFilterCondition} from "./attendance-template-filters";
import type {TemplateSubjects} from "./attendance-template-rules";

// Expand only at execution time. Saved criteria and locked snapshots keep the
// original IDs. The existing SQL predicate still handles effective concurrent
// assignments, including assignments that overlap only part of the period.
export async function withTemplateDepartmentDescendants<T extends TemplateSubjects>(prisma:PrismaService,subject:T):Promise<T>{
  if(subject.subjectMode!=="criteria")return subject;
  const raw=subject.criteriaGroups;
  if(raw!=null&&!Array.isArray(raw))return subject;
  const groups=raw as {conditions:TemplateFilterCondition[]}[]|undefined;
  if(groups?.some(group=>!Array.isArray(group?.conditions)||!group.conditions.length||group.conditions.some(condition=>!validTemplateFilter(condition))))return subject;
  const roots=[...new Set([...subject.departmentIds,...(groups??[]).flatMap(group=>group.conditions.filter(condition=>condition.field==="department").flatMap(condition=>condition.ids))])];
  if(!roots.length)return subject;
  const children=new Map<string,Set<string>>(),visited=new Set(roots);
  let pending=roots;
  while(pending.length){
    const rows=await prisma.department.findMany({where:{parentId:{in:pending}},select:{id:true,parentId:true}});
    const next:string[]=[];
    for(const row of rows){
      if(!row.parentId)continue;
      const siblings=children.get(row.parentId)??new Set<string>();siblings.add(row.id);children.set(row.parentId,siblings);
      if(!visited.has(row.id)){visited.add(row.id);next.push(row.id);}
    }
    pending=next;
  }
  const descendants=new Map(roots.map(root=>{
    const ids=new Set([root]),queue=[root];
    for(let index=0;index<queue.length;index++)for(const child of children.get(queue[index])??[])if(!ids.has(child)){ids.add(child);queue.push(child);}
    return [root,[...ids]] as const;
  }));
  const expand=(ids:string[])=>[...new Set(ids.flatMap(id=>descendants.get(id)??[id]))];
  return {...subject,departmentIds:expand(subject.departmentIds),criteriaGroups:groups?.map(group=>({conditions:group.conditions.map(condition=>condition.field==="department"?{...condition,ids:expand(condition.ids)}:condition)}))};
}
