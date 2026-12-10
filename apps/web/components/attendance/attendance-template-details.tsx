import Link from "next/link";
import type {TemplateReport,TemplateStandardRule} from "@/lib/attendance-template-types";
import styles from "./attendance-subreport.module.css";

const date=(value:string|null)=>value?value.slice(0,10).split("-").reverse().join("/"):"";
const scopes={SHIFTS:"Ca (SHIFTS)",DATES:"Ngày (DATES)",OVERTIMES:"Làm thêm (OVERTIMES)",MONTH:"Tháng (MONTH)"};
const kinds={formula:"Công thức",column:"Cột mới ($col$2:$col$i)",constant:"Hằng số ($B$i)"};
// 1Office writes formulas with a leading "=" (constants stay as typed); stored expressions may omit it.
const shownFormula=(kind:string,expression:string|null|undefined)=>{const value=(expression??"").trim();if(!value)return "--";return kind==="constant"||value.startsWith("=")?value:`=${value}`;};
const standards:Record<TemplateStandardRule["mode"],string>={cycle_sunday:"Số ngày trong bảng chấm công trừ chủ nhật",cycle_weekend:"Số ngày trong bảng chấm công trừ T7, CN",cycle_half_saturday:"Số ngày trong bảng chấm công trừ nửa T7 và ngày CN",cycle_sunday_adjustment:"Số ngày trong bảng chấm công trừ CN và n ngày",scheduled_shifts:"Tổng số ca được phân trong bảng chấm công",cycle_rest_days:"Tổng số ngày trong bảng chấm công trừ số ngày nghỉ tuần",start_sunday:"Số ngày trong tháng bắt đầu trừ chủ nhật",start_weekend:"Số ngày trong tháng bắt đầu trừ T7, CN",end_sunday:"Số ngày trong tháng kết thúc trừ chủ nhật",end_weekend:"Số ngày trong tháng kết thúc trừ T7, CN",custom:"Tùy chỉnh"};

export function AttendanceTemplateDetails({data,canEdit=false}:{data:TemplateReport;canEdit?:boolean}){
  const template=data.template;
  const rows=template.formulaRows?.length?template.formulaRows:[{scope:"SHIFTS" as const,kind:"formula" as const,key:"CAL_MEALDAY",label:"Công ăn",expression:template.mealShiftFormula,result:"number",personal:false,company:false,displayLabel:"",description:""},{scope:"OVERTIMES" as const,kind:"formula" as const,key:"CAL_MEALDAY",label:"Công ăn",expression:template.mealOvertimeFormula,result:"number",personal:false,company:false,displayLabel:"",description:""}];
  const names=(ids:string[],kind:"department"|"position")=>{if(!ids.length)return "Tất cả";const known=ids.map(id=>data.items.find(row=>row.employee[kind]?.id===id)?.employee[kind]?.name).filter(Boolean);return [...known,...(known.length<ids.length?[`${ids.length-known.length} đối tượng khác`]:[])].join(", ");};
  return <section className={styles.reportDetail} aria-label="Chi tiết bảng chấm công">
    <h2>Thông tin chung</h2>
    <dl className={styles.detailFacts}>
      <div><dt>Tên bảng chấm công</dt><dd><span className={styles.detailName}>{template.name}</span>{canEdit&&<> · <Link href={`/user/attendance/timesheet/boards?edit=${template.id}`}>Sửa cấu hình</Link></>}</dd></div><div><dt>Loại đối tượng</dt><dd>{template.subjectMode==="list"?"Danh sách":"Đối tượng"}</dd></div>
      <div><dt>Chu kỳ công ngày</dt><dd>{template.fromDay} → {template.toDay===31?"Cuối tháng":template.toDay} ({template.endNextMonth?"tháng kế tiếp":"hàng tháng"})</dd></div><div><dt>Thời gian áp dụng</dt><dd>{date(template.effectiveFrom)}{template.effectiveTo?` → ${date(template.effectiveTo)}`:""}</dd></div>
      <div><dt>Nhân sự có quyền xem</dt><dd>{template.viewerIds.length?`${template.viewerIds.length} nhân sự`:"--"}</dd></div><div><dt>Hoạt động</dt><dd><span className={styles.detailStatus}>{template.active?"Hoạt động":"Không hoạt động"}</span></dd></div>
      <div className={styles.detailWide}><dt>Tách dòng chấm công của nhân sự</dt><dd>--</dd></div>
      <div className={styles.detailWide}><dt>Mô tả</dt><dd>{template.description||"--"}</dd></div>
    </dl>
    <h2>Công thức chấm công</h2><div className={styles.detailTableWrap}><table className={styles.detailTable}><thead><tr><th>Bảng</th><th>Thay đổi</th><th>Tên cột/ô</th><th>Từ khóa</th><th>Công thức/giá trị</th><th>Kết quả</th><th>Bảng công cá nhân</th><th>Bảng công</th><th>Tên hiển thị ở bảng công</th><th>Mô tả</th></tr></thead><tbody>{rows.map((row,index)=><tr key={index}><td>{scopes[row.scope]}</td><td>{kinds[row.kind]}</td><td>{row.label}</td><td>{row.key}</td><td>{shownFormula(row.kind,row.expression)}</td><td>--</td><td>{row.personal?"Có":"Không"}</td><td>{row.company?"Có":"Không"}</td><td>{row.displayLabel||"--"}</td><td>{row.description||"--"}</td></tr>)}</tbody></table></div>
    <h2>Công chuẩn</h2><div className={styles.detailTableWrap}><table className={styles.detailTable}><thead><tr><th>Cách tính</th><th>Giá trị</th><th>Phòng ban</th><th>Vị trí</th></tr></thead><tbody>{template.standardRules?.length?template.standardRules.map((rule,index)=><tr key={index}><td>{standards[rule.mode]}</td><td>{rule.expression||"Tự động tính"}</td><td>{names(rule.departmentIds,"department")}</td><td>{names(rule.positionIds,"position")}</td></tr>):<tr><td colSpan={4}>--</td></tr>}</tbody></table></div>
    <h2>Danh sách nhân sự</h2><div className={styles.detailTableWrap}><table className={styles.detailTable}><thead><tr><th>Mã NV</th><th>Họ và tên</th><th>Phòng ban</th><th>Vị trí</th><th>Chức danh</th></tr></thead><tbody>{data.items.map(row=><tr key={row.employee.id}><td>{row.employee.code}</td><td>{row.employee.fullName}</td><td>{row.employee.department.name}</td><td>{row.employee.position?.name??"--"}</td><td>{row.employee.jobTitle?.name??"--"}</td></tr>)}</tbody></table></div>
  </section>;
}
