import {automaticReportUnits} from "./automatic-report-units";
import {parseAttendanceTabFilter,AUTOMATIC_TAB_FIELDS,automaticTabFilterWhere} from "./attendance-tab-filter";
it("AT-38 preserves automatic absence minutes in the template but respects explicit or adjusted values",()=>{
 const day={flags:["scheduled_auto_attendance","absence"],workedMinutes:330,workUnits:0.69,paidLeaveUnits:0,policySnapshot:{workUnitRoundingHundredths:1}};
 const shift={requiredMinutes:480,workUnits:1};
 expect(automaticReportUnits(day,shift)).toBe(0.6875);
 const recorded={...day,workedMinutes:250,workUnits:0.52,flags:["absence","absence_requires_punches"]};
 expect(automaticReportUnits(recorded,shift)).toBe(0.5208);
 expect(automaticReportUnits({...recorded,flags:[...recorded.flags,"manual"]},shift)).toBe(0.52);
 expect(automaticReportUnits({...day,flags:[...day.flags,"adjusted"]},shift)).toBe(0.69);
 expect(automaticReportUnits({...day,workUnits:0.75},shift)).toBe(0.75);
 expect(automaticReportUnits({...day,policySnapshot:{workUnitRoundingHundredths:25}},shift)).toBe(0.69);
});
it("AT-38 restricts position text to automatic attendance, with OR outside each group",()=>{
 const criteria=JSON.stringify([{positionName:" Giám đốc nhân sự "},{code:"QA"}]);
 expect(()=>parseAttendanceTabFilter(criteria)).toThrow();
 expect(automaticTabFilterWhere(parseAttendanceTabFilter(criteria,AUTOMATIC_TAB_FIELDS),[])).toEqual({OR:[{AND:[{employee:{position:{name:{contains:"Giám đốc nhân sự",mode:"insensitive"}}}}]},{AND:[{employee:{AND:[{code:{contains:"QA",mode:"insensitive"}}]}}]}]});
});