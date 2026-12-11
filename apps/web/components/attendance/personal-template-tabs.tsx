import Link from "next/link";
import type {PersonalTemplateChoice} from "@/lib/personal-attendance-templates";
export function PersonalTemplateTabs({items,selected,month}:{items:PersonalTemplateChoice[];selected?:string;month:string}){
 return <nav className="attendance-board-tabs" aria-label="Bảng công cá nhân"><Link className={!selected?"is-active":undefined} aria-current={!selected?"page":undefined} href={`/user/attendance?month=${month}`}>Bảng công toàn bộ công ty</Link>{items.map(item=><Link key={item.id} className={selected===item.id?"is-active":undefined} aria-current={selected===item.id?"page":undefined} href={`/user/attendance?month=${month}&template=${item.id}`}>{item.name}</Link>)}</nav>;
}
