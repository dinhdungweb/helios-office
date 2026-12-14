export type ReportDisplay="work_total"|"work_shift"|"hours_total"|"hours_shift"|"minutes_total"|"minutes_shift";
export function templateDisplay(requested:string|undefined,common:string|undefined):ReportDisplay {
  if(requested&&requested!=="default"&&["work_total","work_shift","hours_total","hours_shift"].includes(requested))return requested as ReportDisplay;
  switch(common){
    case "total_units":return "work_total";
    case "total_hours":return "hours_total";
    case "shift_hours":return "hours_shift";
    case "total_minutes":return "minutes_total";
    case "shift_minutes":return "minutes_shift";
    default:return "work_shift";
  }
}
// Match the expression evaluator precision. UNIT_BLOCK is applied in the OT
// formula, never a second time to an ordinary shift, a day or the month.
export function templateRound(value:number){
  return Math.round(value * 1e6) / 1e6;
}
export function templateDisplayCell(mode:ReportDisplay,workUnits:number|null,minutes:number,overtimeMinutes:number,overtimeUnits:number|null):number|null{
  if(mode.startsWith("work")){
    if(workUnits===null||mode==="work_total"&&overtimeUnits===null)return null;
    return templateRound(workUnits+(mode==="work_total"?(overtimeUnits??0):0));
  }
  const total=minutes+(mode.endsWith("_total")?overtimeMinutes:0);
  return Number((mode.startsWith("hours")?total/60:total).toFixed(2));
}
export function dailyOvertimeLimit(mode:string|undefined,plannedMinutes:number):number|null{
  switch(mode){
    case "standard":return plannedMinutes>0?plannedMinutes/2:null;
    case "weekly":return plannedMinutes>0?Math.max(0,720-plannedMinutes):null;
    case "hazardous":return plannedMinutes>0?Math.max(0,Math.min(180,540-plannedMinutes)):null;
    default:return null;
  }
}
