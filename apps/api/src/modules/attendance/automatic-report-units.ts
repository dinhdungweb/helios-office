// Trial 553 keeps four decimals for automatic or punch-required attendance with an
// absence. Restore the minute ratio only when it explains the recorded cents.
export function automaticReportUnits(day:{flags:string[];workedMinutes:number;workUnits:unknown;paidLeaveUnits:unknown;policySnapshot:unknown},shift:{requiredMinutes:number;workUnits:number}|null){
 const stored=Number(day.workUnits);
 const policy=day.policySnapshot as {workUnitRoundingHundredths?:number;shiftParts?:unknown[]}|null;
 if(!shift||!day.flags.includes("absence")||
 (!day.flags.includes("scheduled_auto_attendance") && !day.flags.includes("absence_requires_punches"))||
 day.flags.some(f=>["manual","adjusted","business_trip","explained"].includes(f))||Number(day.paidLeaveUnits)!==0||
 policy?.workUnitRoundingHundredths!==1||(policy.shiftParts?.length??0)>1||
 shift.requiredMinutes<=0||day.workedMinutes<=0||day.workedMinutes>=shift.requiredMinutes)return stored;
 const units=shift.workUnits*day.workedMinutes/shift.requiredMinutes;
 return Math.round(units*100)===Math.round(stored*100)?Math.round(units*10000)/10000:stored;
}