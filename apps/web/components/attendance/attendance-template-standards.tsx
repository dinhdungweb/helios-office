"use client";
import {Button} from "@/components/ui/primitives";
import {FormSelect} from "@/components/ui/form-controls";
import {AssignmentMultiSelect} from "@/components/hcns/assignment-multi-select";
import type {TemplatePerson,TemplateStandardRule} from "@/lib/attendance-template-types";
import table from "./attendance-subreport.module.css";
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
export function AttendanceTemplateStandards({value,onChange,people}:{value:TemplateStandardRule[];onChange:(rows:TemplateStandardRule[])=>void;people:TemplatePerson[]}){
 const departments=[...new Map(people.map(person=>[person.department.id,person.department])).values()].map(item=>({value:item.id,label:item.name}));
 const positions=[...new Map(people.flatMap(person=>person.position?[[person.position.id,person.position] as const]:[])).values()].map(item=>({value:item.id,label:item.name}));
 const change=(index:number,patch:Partial<TemplateStandardRule>)=>onChange(value.map((row,i)=>i===index?{...row,...patch}:row));
 return <><h3>Công chuẩn</h3><p className={table.notice}>Với Tùy chỉnh, nhập công thức, ví dụ: =TOTAL_DAY - TOTAL_SUNDAY. Phòng ban, vị trí để trống áp dụng tất cả; nhóm cụ thể hơn được ưu tiên.</p><div className={table.tableWrap}><table className={`${table.table} ${css.standardRows}`}><thead><tr><th>Cách tính</th><th>Giá trị</th><th>Phòng ban</th><th>Vị trí</th><th/></tr></thead><tbody>{value.map((row,i)=><tr key={i}>
  <td><FormSelect floating ariaLabel={`Cách tính công chuẩn nhóm ${i+1}`} menuLabel="Cách tính" placeholder="Cách tính" value={row.mode} options={modes} onValueChange={mode=>change(i,{mode:mode as TemplateStandardRule["mode"],expression:mode==="cycle_sunday_adjustment"?"0":""})}/></td>
  <td>{row.mode==="custom"||row.mode==="cycle_sunday_adjustment"?<input aria-label={`Giá trị công chuẩn nhóm ${i+1}`} required maxLength={500} value={row.expression} onChange={e=>change(i,{expression:e.target.value})} placeholder={row.mode==="custom"?"=TOTAL_DAY-TOTAL_SUNDAY":"Số ngày trừ thêm"}/>:<input aria-label={`Giá trị công chuẩn nhóm ${i+1}`} disabled value="Tự động tính"/>}</td>
  <td><AssignmentMultiSelect label={`Phòng ban công chuẩn nhóm ${i+1}`} options={departments} value={row.departmentIds} onChange={departmentIds=>change(i,{departmentIds})}/></td>
  <td><AssignmentMultiSelect label={`Vị trí công chuẩn nhóm ${i+1}`} options={positions} value={row.positionIds} onChange={positionIds=>change(i,{positionIds})}/></td>
  <td><Button variant="text" aria-label={`Bỏ nhóm công chuẩn ${i+1}`} onClick={()=>onChange(value.filter((_,index)=>index!==i))}>×</Button></td>
 </tr>)}</tbody></table></div><Button variant="text" disabled={value.length>=100} onClick={()=>onChange([...value,{mode:"cycle_rest_days",expression:"",departmentIds:[],positionIds:[]}])}>＋ Thêm nhóm công chuẩn</Button></>;
}
