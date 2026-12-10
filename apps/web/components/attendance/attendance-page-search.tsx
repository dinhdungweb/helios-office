import {MagnifyingGlass} from "@/lib/icons";

export function AttendancePageSearch({q,hidden={}}:{q:string;hidden?:Record<string,string>}){
  return <form className="user-top-search" role="search" aria-label="Tìm kiếm chấm công">
    <MagnifyingGlass size={17} aria-hidden="true"/>
    <input name="q" type="search" aria-label="Tìm kiếm chấm công" placeholder="Tìm kiếm" defaultValue={q}/>
    {Object.entries(hidden).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}
  </form>;
}
