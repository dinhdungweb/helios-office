// Numeric attendance outputs persisted with a frozen template report for downstream payroll.
export const TEMPLATE_CORE_KEYS=["CAL_WORKDAY","CAL_WORKHOUR","CAL_WORKMINUTE","CAL_WORKDAY_OVERTIME","CAL_WORKHOUR_OVERTIME","CAL_WORKMINUTE_OVERTIME"] as const;
export const TEMPLATE_OT_KINDS=["SHIFTDAY","LEAVEDAY","HOLIDAY"] as const;
export function templateCalculatedCore(values:Record<string,number|string|null>|undefined|null){
  return Object.fromEntries([...TEMPLATE_CORE_KEYS,...TEMPLATE_OT_KINDS.flatMap(kind=>["HOUR_OVERTIME_"+kind,"CAL_HOUR_OVERTIME_"+kind])].map(key=>[key,typeof values?.[key]==="number"&&Number.isFinite(values[key])?values[key] as number:null]));
}
