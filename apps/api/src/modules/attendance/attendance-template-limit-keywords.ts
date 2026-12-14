import type {AttendanceKeyword} from "./attendance-template-keywords";

export const overtimeKinds = ["NORMAL","DAYOFF","HOLIDAY"] as const;
export const overtimeBands = ["LIGHT","NIGHT"] as const;
const month = (key:string,label:string,expression?:string):AttendanceKeyword =>
  ({key,label,scopes:["MONTH"],...(expression?{defaults:{MONTH:expression}}:{})});
const overtime = (key:string,label:string):AttendanceKeyword => ({key,label,scopes:["OVERTIMES"]});
const within = "SUM(OVERTIMES!CAL_WORKHOUR_EXEMPT)";
const beyond = "SUM(OVERTIMES!CAL_WORKHOUR_BEYOND)";

export const limitKeywords:AttendanceKeyword[] = [
  month("SHIFT_CODE","Ca được phân trong tháng"),
  overtime("CAL_WORKHOUR_EXEMPT","Giờ làm thêm trong ngưỡng (miễn thuế)"),
  overtime("CAL_WORKHOUR_BEYOND","Giờ làm thêm vượt ngưỡng"),
  {key:"OVERTIME_YESTERDAY",label:"Làm thêm ngày hôm trước",scopes:["DATES","OVERTIMES"]},
  overtime("OVERTIME_YESTERDAY_TYPE","Ngày trước là ngày thường, hay ngày lễ"),
  overtime("OVERTIME_YESTERDAY_TIME_START","Thời gian bắt đầu làm thêm hôm trước"),
  overtime("OVERTIME_YESTERDAY_TIME_END","Thời gian kết thúc làm thêm hôm trước"),
  month("OVERTIME_HOUR_TOTAL","Tổng giờ làm thêm trong tháng",within+"+"+beyond),
  month("OVERTIME_HOUR_EXEMPT","Giờ làm thêm trong ngưỡng - miễn thuế (tháng)",within),
  month("OVERTIME_HOUR_BEYOND","Giờ làm thêm vượt ngưỡng (tháng)",beyond),
  month("OVERTIME_YEAR_HOUR_BEFORE","Giờ làm thêm lũy kế các tháng TRƯỚC trong năm"),
  month("OVERTIME_YEAR_HOUR_TOTAL","Tổng giờ làm thêm lũy kế cả năm"),
  month("OVERTIME_YEAR_HOUR_EXEMPT","Giờ làm thêm miễn thuế lũy kế cả năm"),
  month("OVERTIME_YEAR_HOUR_BEYOND","Giờ làm thêm vượt ngưỡng lũy kế cả năm"),
  month("OVERTIME_YEAR_HOUR_REMAIN","Giờ làm thêm còn được phép trong năm"),
  month("OVERTIME_OVER_DAY","Có ngày vượt ngưỡng giờ làm thêm/ngày"),
  month("OVERTIME_OVER_MONTH","Đã vượt ngưỡng giờ làm thêm/tháng"),
  month("OVERTIME_OVER_YEAR","Đã vượt ngưỡng giờ làm thêm/năm"),
  month("OVERTIME_MAX_MONTH","Ngưỡng giờ làm thêm/tháng"),
  month("OVERTIME_MAX_YEAR","Ngưỡng giờ làm thêm/năm")
];
for (const [i,kind] of overtimeKinds.entries()) for (const [j,band] of overtimeBands.entries()) {
  const suffix = kind+"_"+band;
  const label = ["ngày thường","ngày nghỉ tuần","ngày lễ, Tết"][i]+" - ca "+(j?"đêm":"ngày");
  const key = "OVERTIME_BEYOND_"+suffix;
  const criteria = i===2?"HOLIDAY,1":"LEAVEDAY,"+i+",OVERTIMES!HOLIDAY,0";
  limitKeywords.push({
    key,label:"Giờ làm thêm vượt ngưỡng - "+label,scopes:["DATES","MONTH"],
    defaults:{DATES:"SUMIFS(OVERTIMES!CAL_WORKHOUR_BEYOND,OVERTIMES!DATE,DATE,OVERTIMES!NIGHT,"+j+",OVERTIMES!"+criteria+")",MONTH:"SUM(DATES!"+key+")"}
  },month("OVERTIME_YEAR_BEYOND_"+suffix,"Lũy kế năm - làm thêm VƯỢT ngưỡng "+label),
    month("OVERTIME_YEAR_EXEMPT_"+suffix,"Lũy kế năm - làm thêm trong ngưỡng "+label));
}
