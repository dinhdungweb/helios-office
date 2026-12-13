export const suffixes = {
  department:"cùng phòng ban", branch:"cùng chi nhánh",
  company:"cùng công ty", management:"của đơn vị quản lý"
} as const;

export function resolveRelativeViewer(id:string, catalog:{id:string;name:string;category:string}[]) {
  const [kind,key,scope,...extra]=id.split(":");
  if(!key || extra.length) return null;
  if(kind==="@supervisor" && scope===undefined){
    const unit=catalog.find(entry=>entry.id==="@department:"+key);
    return unit ? {id,name:"Giám sát "+unit.name,category:"Giám sát tại phòng ban"} : null;
  }
  if(kind==="@departmentPosition" && scope){
    const unit=catalog.find(entry=>entry.id==="@department:"+key);
    const position=catalog.find(entry=>entry.id==="@position:"+scope);
    return unit && position ? {id,name:unit.name+" - "+position.name,category:"Phòng ban, vị trí"} : null;
  }
  if(!["@positionRelative","@jobTitleRelative"].includes(kind)||!Object.hasOwn(suffixes,scope))return null;
  const base=catalog.find(entry=>entry.id===kind.slice(0,-8)+":"+key);
  if(!base)return null;
  const suffix=suffixes[scope as keyof typeof suffixes];
  return {id,name:base.name+" "+suffix,category:base.category+" "+suffix};
}
