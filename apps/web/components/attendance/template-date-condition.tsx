"use client";
import {CalendarBlank} from "@/lib/icons";
import {dateConditionOptions,offsetCaptions} from "@/lib/attendance-condition-options";
import {filterNeedsValue} from "@/lib/attendance-template-filters";
import {TemplateFilterDate} from "./template-filter-date";
import css from "./attendance-template.module.css";

type Props={operator:string;label:string;values:string[];set:(values:string[])=>void};

export function TemplateDateCondition({operator,label,values,set}:Props){
  const [start="",end=""]=values;
  if(Object.hasOwn(offsetCaptions,operator)){
    return <div className={css.conditionOffsetPair}>
      <div className={css.dateOffsetCaption}><CalendarBlank size={14} aria-hidden="true"/><input className="form-control" aria-label={label} disabled value={offsetCaptions[operator]}/></div>
      <label className={css.conditionDayOffset}>
        <input className="form-control" aria-label={label+" số ngày"} type="number" min={-36500} max={36500} step={1} value={start} onChange={e=>set([e.target.value])}/>
        <span aria-hidden="true">ngày</span>
      </label>
    </div>;
  }
  if(!filterNeedsValue(operator)){
    const period=dateConditionOptions.find(o=>o.value===operator)?.label.replace(/^trong /,"")??"";
    const caption=operator==="any"?"Không áp dụng":operator==="today"?"Ngày hiện tại":period.charAt(0).toUpperCase()+period.slice(1);
    return <input className="form-control" aria-label={label} disabled value={caption}/>;
  }
  return <div className={css.conditionDates}>
    <TemplateFilterDate ariaLabel={label+" từ ngày"} value={start} onValueChange={v=>set(operator==="between"?[v,end]:[v])}/>
    {operator==="between"&&<TemplateFilterDate ariaLabel={label+" đến ngày"} value={end} min={start||undefined} onValueChange={v=>set([start,v])}/>}
  </div>;
}
