"use client";
import {Button} from "@/components/ui/primitives";
import {FormSelect} from "@/components/ui/form-controls";
import {AssignmentMultiSelect} from "@/components/hcns/assignment-multi-select";
import type {TemplatePerson,TemplateStandardRule,TemplateCatalogs} from "@/lib/attendance-template-types";
import css from "./attendance-template.module.css";
const modes=[
 {value:"cycle_sunday",label:"Số ngày trong bảng chấm công trừ chủ nhật"},
 {value:"cycle_weekend",label:"Số ngày trong bảng chấm công trừ T7, CN"},
 {value:"cycle_half_saturday",label:"Số ngày trong bảng chấm công trừ nửa T7 và ngày CN"},
 {value:"cycle_sunday_adjustment",label:"Số ngày trong bảng chấm công trừ CN và n ngày"},
 {value:"scheduled_shifts",label:"Tổng số ca được phân trong bảng chấm công"},
 {value:"cycle_rest_days",label:"Tổng số ngày trong bảng chấm công trừ số ngày nghỉ tuần"},
 {value:"start_sunday",label:"Số ngày trong tháng bắt đầu trừ chủ nhật"},
 {value:"start_weekend",label:"Số ngày trong tháng bắt đầu trừ T7, CN"},
 {value:"end_sunday",label:"Số ngày trong tháng kết thúc trừ chủ nhật"},
 {value:"end_weekend",label:"Số ngày trong tháng kết thúc trừ T7, CN"},
 {value:"custom",label:"Tùy chỉnh"}
];
export function AttendanceTemplateStandards({value,onChange,people,catalogs}:{value:TemplateStandardRule[];onChange:(rows:TemplateStandardRule[])=>void;people:TemplatePerson[];catalogs?:TemplateCatalogs}){
 const departments=(catalogs?.departments??[...new Map(people.map(person=>[person.department.id,person.department])).values()]).map(item=>({value:item.id,label:item.name}));
 const positions=(catalogs?.positions??[...new Map(people.flatMap(person=>person.position?[[person.position.id,person.position] as const]:[])).values()]).map(item=>({value:item.id,label:item.name}));
 const change=(index:number,patch:Partial<TemplateStandardRule>)=>onChange(value.map((row,i)=>i===index?{...row,...patch}:row));
 return <details open className={css.formulaSection}><summary className={css.formulaHeading}><h3>Công chuẩn</h3></summary><p className={css.standardHint}>Đối với lựa chọn tùy chỉnh, giá trị có thể cài đặt như công thức chấm công.<br/>Ví dụ: =TOTAL_DAY - TOTAL_SUNDAY</p><div className={css.formulaWrap}><table className={css.standardRows}><thead><tr><th>Cách tính</th><th>Giá trị</th><th>Phòng ban</th><th>Vị trí</th><th/></tr></thead><tbody>{!value.length&&<tr><td><FormSelect floating ariaLabel="Cách tính công chuẩn nhóm 1" menuLabel="Cách tính" placeholder="Chọn cách tính công chuẩn" value="" options={modes} onValueChange={mode=>onChange([{mode:mode as TemplateStandardRule["mode"],expression:mode==="cycle_sunday_adjustment"?"0":"",departmentIds:[],positionIds:[]}])}/></td><td><input disabled aria-label="Giá trị công chuẩn nhóm 1" value="Tự động tính"/></td><td><AssignmentMultiSelect placeholder="Tất cả" label="Tất cả phòng ban" options={departments} value={[]} onChange={()=>{}} disabled/></td><td><AssignmentMultiSelect placeholder="Tất cả" label="Tất cả vị trí" options={positions} value={[]} onChange={()=>{}} disabled/></td><td/></tr>}{value.map((row,i)=><tr key={i}>
  <td><FormSelect floating ariaLabel={`Cách tính công chuẩn nhóm ${i+1}`} menuLabel="Cách tính" placeholder="Cách tính" value={row.mode} options={modes} onValueChange={mode=>change(i,{mode:mode as TemplateStandardRule["mode"],expression:mode==="cycle_sunday_adjustment"?"0":""})}/></td>
  <td>{row.mode==="custom"||row.mode==="cycle_sunday_adjustment"?<input aria-label={`Giá trị công chuẩn nhóm ${i+1}`} required maxLength={501} value={row.expression} onChange={e=>change(i,{expression:e.target.value})} placeholder={row.mode==="custom"?"=TOTAL_DAY-TOTAL_SUNDAY":"Số ngày trừ thêm"}/>:<input aria-label={`Giá trị công chuẩn nhóm ${i+1}`} disabled value="Tự động tính"/>}</td>
  <td><AssignmentMultiSelect placeholder="Tất cả" label="Tất cả phòng ban" options={departments} value={row.departmentIds} onChange={departmentIds=>change(i,{departmentIds})}/></td>
  <td><AssignmentMultiSelect placeholder="Tất cả" label="Tất cả vị trí" options={positions} value={row.positionIds} onChange={positionIds=>change(i,{positionIds})}/></td>
  <td><Button variant="text" aria-label={`Bỏ nhóm công chuẩn ${i+1}`} onClick={()=>onChange(value.filter((_,index)=>index!==i))}>×</Button></td>
 </tr>)}</tbody></table></div><Button className={css.addRow} aria-label="Thêm nhóm công chuẩn" variant="text" disabled={value.length>=100} onClick={()=>onChange([...value,{mode:"cycle_rest_days",expression:"",departmentIds:[],positionIds:[]}])}>＋</Button></details>;
}
