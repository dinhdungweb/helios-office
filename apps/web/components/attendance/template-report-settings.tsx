"use client";
import {FormSelect} from "@/components/ui/form-controls";
import type {TemplateReportSettings} from "@/lib/attendance-template-types";
import css from "./attendance-template.module.css";

export const splitOptions=[{value:"none",label:"Không tách dòng"},{value:"organization",label:"Theo vị trí, phòng ban"},{value:"position_salary",label:"Theo thay đổi lương"},{value:"contract",label:"Theo hợp đồng lao động"}];
export const displayOptions=[{value:"default",label:"Theo cài đặt chung"},{value:"work_total",label:"Công theo ca + làm thêm"},{value:"work_shift",label:"Công theo ca"},{value:"hours_total",label:"Giờ theo ca + làm thêm"},{value:"hours_shift",label:"Giờ theo ca"}];
export const dailyLimitOptions=[{value:"default",label:"Không đặt riêng"},{value:"standard",label:"Theo ngày tiêu chuẩn (50%)"},{value:"weekly",label:"Theo tuần / ca vắt (tổng tối đa 12 giờ)"},{value:"hazardous",label:"Ca nặng nhọc (3 giờ tăng ca, tổng 9 giờ)"}];
export function TemplateSettings({value,onChange}:{value:TemplateReportSettings;onChange:(patch:Partial<TemplateReportSettings>)=>void}){
  return <details open className={css.section}><summary>Cài đặt khác</summary><div className={css.generalFields}>
    <div className={css.field}><span>Tách dòng chấm công của nhân sự</span><FormSelect floating ariaLabel="Tách dòng chấm công của nhân sự" menuLabel="Tách dòng" placeholder="Chọn" value={value.splitMode??"none"} options={splitOptions} onValueChange={v=>onChange({splitMode:v})}/><p className={css.fieldHelp}>Dựa trên lịch sử nhân sự có ngày hiệu lực. Tách theo công chuẩn, phụ cấp, chức vụ và công chuẩn, hình thức làm việc, cấp bậc chưa hỗ trợ.</p></div>
    <div className={css.field}><span>Hệ số làm tròn</span><FormSelect floating ariaLabel="Hệ số làm tròn" menuLabel="Hệ số làm tròn" placeholder="Chọn" value={String(value.roundingStep??0)} options={[0,0.125,0.25,0.5,1].map(n=>({value:String(n),label:n===0?"0 — Không làm tròn":String(n)}))} onValueChange={v=>onChange({roundingStep:Number(v)})}/><p className={css.fieldHelp}>Làm tròn giá trị công hiển thị theo bội số gần nhất, không sửa công gốc.</p></div>
    <div className={css.field}><span>Hiển thị trên bảng chấm công</span><FormSelect floating ariaLabel="Hiển thị trên bảng chấm công" menuLabel="Hiển thị" placeholder="Chọn" value={value.displayMode??"default"} options={displayOptions} onValueChange={v=>onChange({displayMode:v})}/></div>
    <div className={css.field}><span>Cấu hình hạn mức tăng ca theo ngày</span><FormSelect floating ariaLabel="Cấu hình hạn mức tăng ca theo ngày" menuLabel="Hạn mức tăng ca" placeholder="Chọn" value={value.overtimeDailyLimit??"default"} options={dailyLimitOptions} onValueChange={v=>onChange({overtimeDailyLimit:v})}/><p className={css.fieldHelp}>Cảnh báo đối chiếu trên báo cáo; không tự cắt giờ đã duyệt.</p></div>
    <div className={css.field}><span>Ngưỡng giờ làm thêm</span><FormSelect floating ariaLabel="Ngưỡng giờ làm thêm" menuLabel="Ngưỡng năm" placeholder="Chọn" value={String(value.overtimeAnnualLimit??"")} options={[{value:"",label:"Không đặt riêng"},{value:"200",label:"200 giờ/năm"},{value:"300",label:"300 giờ/năm"}]} onValueChange={v=>onChange({overtimeAnnualLimit:v?Number(v):null})}/></div>
    <label className={css.field}><span>Ghi chú</span><textarea rows={6} maxLength={4000} value={value.reportNote??""} onChange={e=>onChange({reportNote:e.target.value})} placeholder="Ghi chú hiển thị trong báo cáo mẫu"/></label>
  </div></details>;
}
