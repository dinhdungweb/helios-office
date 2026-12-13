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
const groupNames: Record<string, string> = {
  workUnits: "Công chính", overtimeHours: "Làm thêm", overtimeUnits: "Tăng ca"
};

// A closed report from before grouped totals retains its original scalar
// value. Merge leave symbols across pages before writing the workbook.
export function summaryColumns(items: Row[], totals: string[]) {
  return totals.map(key => {
    const labels = [...new Set(items.flatMap(row => row.summary?.[key]?.map(part => part.label) ?? []))];
    const title = (labels.length && groupNames[key]) || TEMPLATE_REPORT_LABELS[key];
    return { key, title, labels };
  });
}

export function summaryValues(row: Row, group: ReturnType<typeof summaryColumns>[number]) {
  if (!group.labels.length) return [templateReportValue(row, group.key)];
  return group.labels.map(label => row.summary?.[group.key]?.find(part => part.label === label)?.value ?? null);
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
 const groups = summaryColumns(data.items, totals);
 const headers=["STT","Mã NV","Họ và tên",...(segmented?["Khoảng hiệu lực"]:[]),...person.map(key=>TEMPLATE_REPORT_LABELS[key]),...dates.flatMap(date=>[date,...daily.map(column=>`${date} · ${column.label} (${column.scope})`)]),...groups.flatMap(g=>g.labels.length?g.labels.map(label=>g.title+" · "+label):[g.title]),...custom.map(column=>column.label)];
 const rows=data.items.map(row=>[numbers.get(row.employee.id)??0,row.employee.code,row.employee.fullName,...(segmented?[row.segment?row.segment.from+" – "+row.segment.to:""]:[]),...person.map(key=>templateReportValue(row,key)),...dates.flatMap(date=>{
  const cell=row.cells.find(cell=>cell.date===date),display=templateCellDisplay(cell,data.today);
  const value=display.symbols.length?display.text+display.symbols.join(""):display.text==="—"?null:display.text&&Number.isFinite(Number(display.text))?Number(display.text):display.text;
  return [value,...daily.map(column=>cell?.formulaValues?.[column.scope+"!"+column.key]??null)];
 }),...groups.flatMap(group=>summaryValues(row,group)),...custom.map(column=>row.formulaValues?.[column.key]??null)]);
 const start = 3 + Number(segmented) + person.length + dates.length * (1 + daily.length);
 const subheaders: Record<number, {title: string; label: string; span: number}> = {};
 let cursor = start;
 for (const group of groups) {
   group.labels.forEach((label, i) => {
     subheaders[cursor + i] = {title: group.title, label, span: i === 0 ? group.labels.length : 0};
   });
   cursor += group.labels.length || 1;
 }
 return {headers,rows,subheaders};
}
