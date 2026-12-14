"use client";
import {useState} from "react";
import dynamic from "next/dynamic";
const NoteEditor=dynamic(()=>import("@/components/ui/rich-note-editor").then(module=>module.RichNoteEditor),{ssr:false});
import {FormSelect} from "@/components/ui/form-controls";
import {TemplatePicker} from "./template-picker";
import type {TemplateReportSettings} from "@/lib/attendance-template-types";
import css from "./attendance-template.module.css";

import {annualLimitOptions,dailyLimitOptions,displayOptions,splitOptions} from "@/lib/attendance-template-settings";
import {X} from "@/lib/icons";

type Choice={value:string;label:string};
function Setting({label,options,value,disabled,change}:{label:string;options:Choice[];value:string;disabled:boolean;change:(value:string)=>void}){
  const selected=options.some(option=>option.value===value);
  return <div className={css.field+" "+css.setting} data-empty={!selected}>
    <span>{label}</span>
    <FormSelect floating disabled={disabled} ariaLabel={label} menuLabel={label} placeholder="Chọn"
      value={selected?value:""} options={options} onValueChange={change}/>
    {selected&&<button type="button" className={css.clearSetting} disabled={disabled}
      aria-label={"Bỏ lựa chọn "+label.toLocaleLowerCase("vi")} onClick={()=>change("")}><X size={14}/></button>}
  </div>;
}
const roundingOptions=[0,0.125,0.25,0.5,1].map(n=>({value:String(n),label:String(n)}));
export function TemplateSettings({value,onChange,disabled=false}:{value:TemplateReportSettings;onChange:(patch:Partial<TemplateReportSettings>)=>void;disabled?:boolean}){
  const [roundingCleared,setRoundingCleared]=useState(false);
  const modes=value.splitModes?.length?value.splitModes:value.splitMode&&value.splitMode!=="default"?[value.splitMode]:[];
  return <details open className={css.section}><summary>Cài đặt khác</summary><div className={css.generalFields}>
    <div className={css.field+" "+css.setting} data-empty={!modes.length}><span>Tách dòng chấm công của nhân sự</span>
      <TemplatePicker multiple disabled={disabled} label="Tách dòng chấm công của nhân sự" placeholder="Chọn" value={modes} options={splitOptions}
        onChange={selected=>{
          const next=selected.includes("none")&&!modes.includes("none")?["none"]:selected.filter(mode=>mode!=="none");
          onChange({splitModes:next.filter(mode=>mode!=="none"),splitMode:next[0]??"default"});
        }}/>
    </div>
    <Setting disabled={disabled} label="Hệ số làm tròn" value={roundingCleared&&value.roundingStep===0?"":String(value.roundingStep??"")} options={roundingOptions}
      change={v=>{setRoundingCleared(!v);onChange({roundingStep:Number(v)});}}/>
    <Setting disabled={disabled} label="Hiển thị trên bảng chấm công" value={value.displayMode??""} options={displayOptions}
      change={v=>onChange({displayMode:v||"default"})}/>
    <Setting disabled={disabled} label="Cấu hình hạn mức tăng ca theo ngày" value={value.overtimeDailyLimit??""} options={dailyLimitOptions}
      change={v=>onChange({overtimeDailyLimit:v||"default"})}/>
    <Setting disabled={disabled} label="Ngưỡng giờ làm thêm" value={String(value.overtimeAnnualLimit??"")} options={annualLimitOptions}
      change={v=>onChange({overtimeAnnualLimit:v?Number(v):null})}/>
    <div className={css.field}><span>Ghi chú</span><NoteEditor label="Ghi chú" disabled={disabled} value={value.reportNote??""} onChange={reportNote=>onChange({reportNote})}/></div>
  </div></details>;
}
