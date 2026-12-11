"use client";
import {ListBullets} from "@/lib/icons";
import {useRef} from "react";
import {Button} from "@/components/ui/primitives";
import {FormSelect} from "@/components/ui/form-controls";
import type {TemplateFormulaRow,TemplateOptions} from "@/lib/attendance-template-types";
import type {TemplateFormulaDraft} from "@/lib/attendance-template-draft";
import {AttendanceTemplateKeywords,TEMPLATE_TABLE_LABELS} from "./attendance-template-keywords";
import css from "./attendance-template.module.css";

const targets=[{value:"CAL_WORKDAY",label:"Công làm việc"},{value:"CAL_WORKHOUR",label:"Giờ làm việc thực tính"},{value:"CAL_WORKMINUTE",label:"Phút làm việc thực tính"},{value:"CAL_MEALDAY",label:"Công ăn"}];
const scopeOrder=["MONTH","DATES","SHIFTS","OVERTIMES","MEETINGS","MISSIONS","CHECKINOUTS"];
export function AttendanceTemplateFormulas({value,onChange,keywords}:{value:TemplateFormulaDraft[];onChange:(rows:TemplateFormulaDraft[])=>void;keywords:TemplateOptions["formulaKeywords"]}){
  const dictionary=useRef<HTMLDialogElement>(null),dictionaryOrigin=useRef<HTMLButtonElement|null>(null);
  const availableTargets=keywords?.filter(keyword=>keyword.calculated).map(keyword=>({value:keyword.key,label:keyword.label,scopes:keyword.scopes}))??targets.map(target=>({...target,scopes:["SHIFTS","DATES","OVERTIMES","MONTH"]}));
  const targetsFor=(scope?:string)=>availableTargets.filter(target=>scope&&target.scopes.includes(scope));
  const rows=value.length?value:[{}];
  const change=(index:number,patch:TemplateFormulaDraft)=>onChange(rows.map((row,i)=>i===index?{...row,...patch}:row));
  return <><details open className={css.formulaSection}><summary className={css.formulaHeading}><h3>Công thức chấm công</h3><Button variant="text" onClick={event=>{event.preventDefault();dictionaryOrigin.current=event.currentTarget;dictionary.current?.showModal();}}><ListBullets size={16} aria-hidden="true"/>Từ khóa</Button></summary><p className={css.fieldHelp}>Công thức tính theo từng ca, ngày hoặc tháng. Dùng Từ khóa để xem dữ liệu nguồn và công thức mặc định của từng bảng.</p>
    <div className={css.formulaWrap}><table className={css.formulaRows}><thead><tr><th>Bảng</th><th>Thay đổi</th><th>Tên cột/ô</th><th>Từ khóa</th><th>Công thức/giá trị</th><th>Kết quả</th><th>Bảng công cá nhân</th><th>Bảng công</th><th>Tên hiển thị bảng công</th><th>Mô tả</th><th/></tr></thead><tbody>{rows.map((row,i)=>{
      const monthly=row.scope==="MONTH",rowTargets=targetsFor(row.scope);
      return <tr key={i}>
      <td><FormSelect floating ariaLabel={`Bảng công thức dòng ${i+1}`} menuLabel="Bảng" placeholder="Chọn bảng" value={row.scope??""} options={scopeOrder.flatMap(scope=>TEMPLATE_TABLE_LABELS.filter(option=>option.value===scope))} onValueChange={scope=>{
        const validTargets=targetsFor(scope),target=validTargets.find(target=>target.value===row.key)??validTargets[0];
        change(i,{scope:scope as TemplateFormulaRow["scope"],...(scope!=="MONTH"&&row.kind==="constant"||scope==="MONTH"&&row.kind==="column"?{kind:undefined}:{}),...(row.kind==="formula"?(target?{key:target.value,label:target.label}:{kind:undefined,key:"",label:""}):{})});
      }}/></td>
      <td><FormSelect floating disabled={!row.scope} ariaLabel={`Thay đổi dòng ${i+1}`} menuLabel="Thay đổi" placeholder="Thay đổi" value={row.kind??""} options={[{value:"column",label:"Cột mới ($col$2:$col$i)",disabled:monthly},{value:"formula",label:"Công thức",disabled:!rowTargets.length},{value:"constant",label:"Hằng số ($B$i)",disabled:!monthly}]} onValueChange={kind=>{
        const target=rowTargets[0];
        change(i,{kind:kind as TemplateFormulaRow["kind"],...(kind==="formula"&&target?{key:target.value,label:target.label,result:"number"}:row.kind==="formula"?{key:"",label:""}:{})});
      }}/></td>
      <td>{row.kind==="formula"?<FormSelect floating ariaLabel={`Đại lượng dòng ${i+1}`} menuLabel="Tên cột/ô" placeholder="Tên cột/ô" value={row.key??""} options={rowTargets} onValueChange={key=>change(i,{key,label:availableTargets.find(target=>target.value===key)?.label??key})}/>:<input disabled={!row.kind} aria-label={`Tên cột dòng ${i+1}`} placeholder="Tên cột/ô" maxLength={200} value={row.label??""} onChange={e=>change(i,{label:e.target.value})}/>}</td>
      <td><input aria-label={`Từ khóa dòng ${i+1}`} placeholder="Từ khóa" readOnly={row.kind==="formula"} maxLength={40} pattern="[A-Z][A-Z0-9_]*" value={row.key??""} onChange={e=>change(i,{key:e.target.value.toUpperCase()})}/></td>
      <td><input aria-label={`Công thức dòng ${i+1}`} placeholder="Công thức/giá trị" maxLength={500} value={row.expression??""} onChange={e=>change(i,{expression:e.target.value})}/></td>
      <td><FormSelect floating disabled={!monthly||row.kind==="formula"} ariaLabel={`Kết quả dòng ${i+1}`} menuLabel="Kết quả" placeholder="Số / chữ" value={row.result??""} options={[{value:"number",label:"Kiểu số"},{value:"text",label:"Kiểu chữ",disabled:row.kind==="formula"}]} onValueChange={result=>change(i,{result:result as "number"|"text"})}/></td>
      <td><FormSelect floating disabled={!monthly} ariaLabel={`Hiển thị cá nhân dòng ${i+1}`} menuLabel="Bảng công cá nhân" placeholder="Chọn" value={row.personal===undefined?"":String(row.personal)} options={[{value:"true",label:"Hiện"},{value:"false",label:"Ẩn"}]} onValueChange={value=>change(i,{personal:value==="true"})}/></td>
      <td><FormSelect floating disabled={!monthly} ariaLabel={`Hiển thị bảng công dòng ${i+1}`} menuLabel="Bảng công" placeholder="Chọn" value={row.company===undefined?"":String(row.company)} options={[{value:"true",label:"Hiện"},{value:"false",label:"Ẩn"}]} onValueChange={value=>change(i,{company:value==="true"})}/></td>
      <td><input disabled={!monthly} aria-label={`Tên hiển thị dòng ${i+1}`} value={row.displayLabel??""} placeholder="Tên hiển thị bảng công" maxLength={200} onChange={e=>change(i,{displayLabel:e.target.value})}/></td>
      <td><input aria-label={`Mô tả dòng ${i+1}`} placeholder="Mô tả" maxLength={1000} value={row.description??""} onChange={e=>change(i,{description:e.target.value})}/></td><td><Button variant="text" aria-label={`Bỏ công thức dòng ${i+1}`} onClick={()=>onChange(rows.filter((_,index)=>index!==i))}>×</Button></td>
    </tr>;})}</tbody></table></div><Button className={css.addRow} aria-label="Thêm công thức" disabled={rows.length>=100} variant="text" onClick={()=>onChange([...rows,{}])}>＋</Button></details>
    <AttendanceTemplateKeywords ref={dictionary} keywords={keywords} onClose={()=>{dictionary.current?.close();dictionaryOrigin.current?.focus();}}/>
  </>;
}
