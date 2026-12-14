export type ViewerOption={id:string;name:string;category:string;code?:string};

const relativeScopes=[
  ["department","cùng phòng ban"],["branch","cùng chi nhánh"],
  ["company","cùng công ty"],["management","của đơn vị quản lý"]
] as const;

export function variants(item:ViewerOption):ViewerOption[]{
  const [kind,key]=item.id.split(":");
  if(kind==="@department")return [{id:"@supervisor:"+key,name:"Giám sát "+item.name,category:item.category,code:"Giám sát tại phòng ban"}];
  if(kind!=="@position"&&kind!=="@jobTitle")return [];
  return relativeScopes.map(([scope,suffix])=>({
    id:kind+"Relative:"+key+":"+scope,name:item.name+" "+suffix,
    category:item.category,code:item.category+" "+suffix
  }));
}

function pairs(position:ViewerOption,department:ViewerOption):ViewerOption[]{
  const p=position.id.slice("@position:".length), d=department.id.slice("@department:".length);
  return [
    {id:"@departmentPosition:"+d+":"+p,name:department.name+" - "+position.name,category:"Phòng ban",code:"Phòng ban, vị trí"},
    {id:"@positionAt:"+p+":"+d,name:position.name+" - "+department.name,category:"Vị trí",code:"Vị trí tại phòng ban"}
  ];
}

export function selectedViewer(options:ViewerOption[],id:string):ViewerOption|undefined {
  const [kind,a,b]=id.split(":");
  if(kind==="@positionAt"||kind==="@departmentPosition"){
    const [pos,dept]=kind==="@positionAt"?[a,b]:[b,a];
    const position=options.find(o=>o.id==="@position:"+pos);
    const department=options.find(o=>o.id==="@department:"+dept);
    if(position&&department)return pairs(position,department).find(o=>o.id===id);
    return;
  }
  if(kind==="@supervisor"||kind==="@positionRelative"||kind==="@jobTitleRelative"){
    const base=options.find(o=>o.id===(kind==="@supervisor"?"@department":kind.slice(0,-8))+":"+a);
    return base&&variants(base).find(o=>o.id===id);
  }
  return options.find(o=>o.id===id);
}

export function viewerMatches(matches:ViewerOption[],query:string,category:string,chosen:Set<string>,selected:string){
  const available=(o:ViewerOption)=>(!category||o.category===category)&&(o.id===selected||!chosen.has(o.id));
  if(!query)return matches.filter(available);
  const items:ViewerOption[]=[];
  const departments=matches.filter(o=>o.id.startsWith("@department:"));
  for(const item of matches){
    if(item.category==="Phòng ban")continue;
    if(available(item))items.push(item);
    if(!category||item.category===category)items.push(...variants(item).filter(available));
  }
  if(!category||category==="Vị trí"||category==="Phòng ban"){
    const positions=matches.filter(o=>o.id.startsWith("@position:"));
    let remaining=100;
    outer: for(const position of positions)for(const department of departments){
      for(const pair of pairs(position,department).filter(available)){
        items.push(pair);
        if(--remaining===0)break outer;
      }
    }
    for(const department of departments){
      items.push(...variants(department).filter(available));
      if(available(department))items.push(department);
    }
  }
  return items;
}
