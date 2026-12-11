import type {TemplateReport} from "./attendance-template-types";
import {templateCellDisplay} from "./attendance-template-cell-display";
export const TEMPLATE_REPORT_LABELS:Record<string,string>={department:"Phòng ban",departmentDetail:"Phòng ban chi tiết",company:"Công ty",branch:"Chi nhánh",workplace:"Nơi làm việc",departmentParent:"Phòng ban cha",departmentFull:"Phòng ban đầy đủ",jobTitle:"Chức vụ",position:"Vị trí",dates:"Ngày chấm công",lateDays:"Đi muộn",earlyDays:"Về sớm",missingDays:"Quên chốt",absentDays:"Nghỉ không lý do",daysOff:"Nghỉ",compensatoryUnits:"Nghỉ bù",annualLeaveUnits:"Nghỉ phép",workUnits:"Công ca",overtimeHours:"Làm thêm (giờ)",overtimeUnits:"Tăng ca (công)",scheduledShiftCount:"Phân ca (số ca)",mealUnits:"Công ăn",totalUnits:"Công tổng",actualUnits:"Công thực tế",workedHours:"Giờ thực tế",standardUnits:"Công chuẩn"};
type Row=TemplateReport["items"][number];
export function templateReportValue(row:Row,key:string):string|number|null{
 if(key==="department")return row.employee.department.name;
 if(key==="departmentDetail"||key==="company"||key==="branch"||key==="workplace")return row[key]??null;
 if(key==="departmentParent")return row.departmentParent??"";
 if(key==="departmentFull")return row.departmentFull??row.employee.department.name;
 if(key==="position")return row.employee.position?.name??"";
 if(key==="jobTitle")return row.employee.jobTitle?.name??"";
 if(key==="totalUnits")return row.totalUnits;
 return row.aggregates?.[key]??null;
}
export function attendanceTemplateExport(data:TemplateReport){
 const columns=data.template.displayColumns?.length?data.template.displayColumns:["department","position","dates","totalUnits"];
 const person=columns.filter(key=>["department","departmentDetail","departmentParent","departmentFull","company","branch","position","jobTitle","workplace"].includes(key));
 const totals=columns.filter(key=>![...person,"dates"].includes(key));
 const dates=columns.includes("dates")?data.dates:[];
 const custom=(data.formulaColumns??[]).filter(column=>column.scope==="MONTH");
 const daily=(data.formulaColumns??[]).filter(column=>column.scope!=="MONTH"&&column.key!=="CAL_WORKDAY");
 const segmented=data.items.some(row=>row.segment);
 const numbers=new Map([...new Set(data.items.map(row=>row.employee.id))].map((id,index)=>[id,index+1]));
 const headers=["STT","Mã NV","Họ và tên",...(segmented?["Khoảng hiệu lực"]:[]),...person.map(key=>TEMPLATE_REPORT_LABELS[key]),...dates.flatMap(date=>[date,...daily.map(column=>`${date} · ${column.label} (${column.scope})`)]),...totals.map(key=>TEMPLATE_REPORT_LABELS[key]),...custom.map(column=>column.label)];
 const rows=data.items.map(row=>[numbers.get(row.employee.id)??0,row.employee.code,row.employee.fullName,...(segmented?[row.segment?row.segment.from+" – "+row.segment.to:""]:[]),...person.map(key=>templateReportValue(row,key)),...dates.flatMap(date=>{
  const cell=row.cells.find(cell=>cell.date===date),display=templateCellDisplay(cell,data.today);
  const value=display.symbols.length?display.text+display.symbols.join(""):display.text==="—"?null:display.text&&Number.isFinite(Number(display.text))?Number(display.text):display.text;
  return [value,...daily.map(column=>cell?.formulaValues?.[column.scope+"!"+column.key]??null)];
 }),...totals.map(key=>templateReportValue(row,key)),...custom.map(column=>row.formulaValues?.[column.key]??null)]);
 return {headers,rows};
}
