import type {TemplateReport} from "./attendance-template-types";
type Cell=TemplateReport["items"][number]["cells"][number];
export function templateCellDisplay(cell:Cell|undefined,today:string){
 const result=cell?.result;
 if(!result||cell.date>today)return {text:"",tone:"muted",symbols:[] as string[]};
 const value=cell.displayValue;
 const absent=result.status==="absent",missing=["missing_checkin","missing_checkout"].includes(result.status);
 const violation=missing||["late","early_leave","late_and_early"].includes(result.status);
 const off=!cell.mission&&!cell.overnightCheckOut&&result.status==="day_off"&&!(value&&value>0);
 const text=off?"N":absent&&!cell.mission&&value===0?"x":value==null?"—":String(Number(value.toFixed(6)));
 const symbols=(cell.leave??[]).map(leave=>["online","onl","work_online","remote_work"].includes(leave.code.toLowerCase())||["xin làm online","làm online","làm việc online"].includes(leave.name.trim().toLocaleLowerCase("vi"))?"ONL":!leave.paid?"KL":leave.symbol);
 if(result.holidayType==="holiday"||result.status==="holiday")symbols.unshift("L");
 if(cell.mission)symbols.push("CT");
 if(cell.overnightCheckOut||result.flags?.includes("explained"))symbols.push("IO");
 if(result.overtimeMinutes>0&&value!=null)symbols.push("+");
 if(missing||!cell.mission&&absent&&Boolean(value&&value>0))symbols.push("V");
 return {text,tone:absent&&!cell.mission||violation?"danger":result.status==="leave"||result.status==="holiday"?"success":"normal",symbols:[...new Set(symbols)]};
}

// A failed numeric operation and a valid blank are different cells in Trial.
// Match the owning column exactly, including errors propagated by a dependency.
export function templateMonthDisplay(row:Pick<TemplateReport["items"][number],"formulaValues"|"formulaIssues">,key:string){
 const value=row.formulaValues?.[key];
 if(value!=null)return value;
 const error=row.formulaIssues?.some(issue=>issue.startsWith("MONTH!"+key+": ")&&issue.endsWith("Phép tính cần giá trị dạng số."));
 return error?"#VALUE!":"—";
}
