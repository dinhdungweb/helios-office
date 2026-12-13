export type ViewerOption={id:string;name:string;category:string;code?:string};

export function selectedViewer(options:ViewerOption[],id:string):ViewerOption|undefined {
  const [kind,pos,dept]=id.split(":");
  if(kind!=="@positionAt")return options.find(o=>o.id===id);
  const position=options.find(o=>o.id==="@position:"+pos);
  const department=options.find(o=>o.id==="@department:"+dept);
  if(position&&department)return {id,name:position.name+" - "+department.name,category:"Vị trí",code:"Vị trí tại phòng ban"};
}

export function viewerMatches(matches:ViewerOption[],query:string,category:string,chosen:Set<string>,selected:string){
  const available=(id:string)=>id===selected||!chosen.has(id);
  const items=matches.filter(o=>(!category||o.category===category)&&available(o.id));
  if(!query||category&&category!=="Vị trí")return items;
  // Trial offers a pair when the same query matches both catalog names.
  // Bound only the additional combinations for very broad searches.
  const departments=matches.filter(o=>o.id.startsWith("@department:"));
  const positions=matches.filter(o=>o.id.startsWith("@position:"));
  let remaining=100;
  for(const position of positions)for(const department of departments){
    const id="@positionAt:"+position.id.slice("@position:".length)+":"+department.id.slice("@department:".length);
    if(!available(id))continue;
    items.push({id,name:position.name+" - "+department.name,category:"Vị trí",code:"Vị trí tại phòng ban"});
    if(--remaining===0)return items;
  }
  return items;
}
