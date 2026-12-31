import {shiftMoreLabels} from "./attendance-template-shiftmore";
import {monthSourceLabels} from "./attendance-template-month-sources";
import {profileLabels} from "./attendance-template-profile";
import {limitKeywords} from "./attendance-template-limit-keywords";
export const ATTENDANCE_FORMULA_TABLES = ["SHIFTS", "DATES", "OVERTIMES", "MEETINGS", "MISSIONS", "CHECKINOUTS", "MONTH"] as const;
export type AttendanceFormulaTable = typeof ATTENDANCE_FORMULA_TABLES[number];
export type AttendanceKeyword = { key: string; label: string; scopes: readonly AttendanceFormulaTable[]; defaults?: Partial<Record<AttendanceFormulaTable, string>>; /** A former name that saved formulas may still use. */ alias?: string };
const sd = ["SHIFTS", "DATES"] as const, sdo = ["SHIFTS", "DATES", "OVERTIMES"] as const;
const sdm = ["SHIFTS", "DATES", "MONTH"] as const;
const all = ATTENDANCE_FORMULA_TABLES;
const sums = (key: string, label: string, scopes: readonly AttendanceFormulaTable[], defaults?: AttendanceKeyword["defaults"]): AttendanceKeyword => ({ key, label, scopes, defaults });
const mainShiftLeave = new Set(["LEAVE","LEAVE_P","LEAVE_NOREASON","LEAVE_WORKHOUR","LEAVE_WORKDAY","LEAVE_NOWORKHOUR","LEAVE_NOWORKDAY"]);
const pair = (key: string, label: string, source = key) => sums(key, label, sdm, {
  DATES: `SUMIFS(SHIFTS!${source},SHIFTS!DATE,DATE${mainShiftLeave.has(key) ? ",SHIFTS!IS_MAIN,1" : ""})`,
  MONTH: key === "LEAVE_P" || key === "LEAVE_NOREASON" ? `SUM(SHIFTS!${source})` : `SUM(DATES!${key})`
});

// Additional names/defaults observed in the live Trial dictionary on 11/12.
// Keep tenant finance/payroll identifiers out of the attendance-only source catalog.
const observedAttendanceKeywords:AttendanceKeyword[]=[
 sums("LEAVE_SIGN","Ký hiệu nghỉ",["SHIFTS","DATES"]),
 sums("WORKHOUR_NB","Số giờ tính nghỉ bù",["SHIFTS","OVERTIMES"]),
 sums("CAL_WORKHOUR_NB","Giờ làm bù thực tính",["SHIFTS","OVERTIMES"],{SHIFTS:"WORKHOUR_NB",OVERTIMES:"WORKHOUR_NB"}),
 sums("ASSIGN_ID","ID phân ca",["SHIFTS"]),
 ...Object.entries(shiftMoreLabels).map(([key,label])=>sums(key,label,["SHIFTS"])),
 sums("SHIFT_TYPE","Loại ca được phân (Hành chính - Ca kíp)",["SHIFTS"]),
 sums("IS_SHIFT_TRANSFER","Ngày đi làm lưu động",["DATES"]),
 // Missing punch flags are observations. Only a configured count contributes to the monthly total.
 sums("NO_CHECKINOUT_NUMBER","Số lần quên chốt",["SHIFTS"],{SHIFTS:"0"}),
 sums("WORKHOUR_DAY","Giờ làm trong ca của ngày thực tế",sd,{DATES:"SUMIFS(SHIFTS!WORKHOUR_DAY,SHIFTS!DATE,DATE)"}),
 ...["TODAY_NIGHT","TODAY_LIGHT","NEXTDAY_NIGHT","NEXTDAY_LIGHT"].map((suffix,index)=>sums("WORKHOUR_"+suffix,["Giờ làm ban đêm (hôm nay)","Giờ làm ban ngày (hôm nay)","Giờ làm ban đêm (hôm sau)","Giờ làm ban ngày (hôm sau)"][index],["SHIFTS"])),
 ...["NIGHT","LIGHT"].map((suffix,index)=>sums("WORKHOUR_OVER_"+suffix,["Giờ làm việc ban đêm của ca liền ngày hôm trước","Giờ làm việc ban ngày của ca liền ngày hôm trước"][index],sd)),
 sums("WORKOFF","Ngày không làm việc",["DATES"],{DATES:"IF( LEAVEDAY + HOLIDAY + TOTAL_SHIFT > 0, 0, 1)"}),
 sums("WORKDAY_ON","Số ngày đi làm",["DATES","MONTH"],{DATES:'IF(CAL_WORKHOUR_SHIFT>0,1,0)',MONTH:"SUM(DATES!WORKDAY_ON)"}),
 sums("TOTAL_CAL_WORKHOUR","Tổng giờ làm việc thực tính",["DATES","MONTH"],{DATES:"CAL_WORKHOUR",MONTH:"SUM(DATES!TOTAL_CAL_WORKHOUR)"}),
 sums("TOTAL_CAL_WORKDAY","Tổng công làm việc thực tính",["DATES","MONTH"],{DATES:"CAL_WORKDAY",MONTH:"SUM(DATES!TOTAL_CAL_WORKDAY)"}),
 sums("WORKHOUR_SHIFT","Giờ làm theo ca",["MONTH"],{MONTH:"SUM(SHIFTS!CAL_WORKHOUR)"}),
 sums("WORKDAY_SHIFT","Công làm theo ca",["MONTH"],{MONTH:"SUM(SHIFTS!CAL_WORKDAY)"}),
 sums("WORKDAY_HOLIDAY","Công ngày lễ",["MONTH"],{MONTH:"SUM(DATES!CAL_WORKDAY_HOLIDAY)"}),
 sums("WORKDAY_MISSION","Công công tác",["MONTH"],{MONTH:"SUM(DATES!CAL_WORKDAY_MISSION)"}),
 ...["WORKDAY","WORKHOUR"].flatMap(unit=>[
  sums(unit+"_OVERTIME",unit==="WORKDAY"?"Công làm thêm thực tế":"Giờ làm thêm thực tế",["DATES","MONTH"],{DATES:`SUMIFS(OVERTIMES!${unit},OVERTIMES!DATE,DATE)`,MONTH:`SUM(DATES!${unit}_OVERTIME)`}),
  ...["CAL_",""] .map(prefix=>sums(prefix+unit+"_OVERTIME_NIGHT",unit==="WORKDAY"?"Công làm thêm ban đêm":"Giờ làm thêm ban đêm",["DATES","MONTH"],{DATES:`SUMIFS(OVERTIMES!${prefix}${unit},OVERTIMES!DATE,DATE,OVERTIMES!NIGHT,1)`,MONTH:`SUM(DATES!${prefix}${unit}_OVERTIME_NIGHT)`}))
 ]),
 ...["HOLIDAY","LEAVEDAY","SHIFTDAY"].flatMap((kind,index)=>[
  sums("HOUR_OVERTIME_"+kind,["Giờ làm thêm ngày lễ","Giờ làm thêm ngày nghỉ tuần","Giờ làm thêm ngày thường"][index],["DATES"],{DATES:`SUMIFS(OVERTIMES!CAL_WORKHOUR,OVERTIMES!DATE,DATE,OVERTIMES!HOLIDAY,${index===0?1:0}${index===0?"":`,OVERTIMES!LEAVEDAY,${index===1?1:0}`})`}),
  sums("CAL_HOUR_OVERTIME_"+kind,["Giờ làm thêm ngày lễ","Giờ làm thêm ngày nghỉ tuần","Giờ làm thêm ngày thường"][index],["MONTH"],{MONTH:`SUM(DATES!HOUR_OVERTIME_${kind})`})
 ]),
 sums("CAL_WORKHOUR_NIGHT","Giờ làm đêm thực tính",["MONTH"],{MONTH:"SUM(DATES!WORKHOUR_NIGHT)"}),
 sums("CAL_WORKHOUR_LIGHT","Giờ làm ngày thực tính",["MONTH"],{MONTH:"SUM(DATES!WORKHOUR_LIGHT)"}),
 ...["POSITION_ROOT_ID","POSITION_ROOT_TITLE","DEPARTMENT_ROOT_ID","DEPARTMENT_ROOT_NAME","DEPARTMENT_FULLNAME","BRANCH_ID","BRANCH_NAME","COMPANY_ID","COMPANY_CODE","COMPANY_NAME","DEPART_BUSINESS"].map((key,index)=>sums(key,["ID vị trí chính","Vị trí chính","ID phòng ban chính","Phòng ban chính","Đường dẫn phòng ban","ID chi nhánh","Chi nhánh","ID công ty","Mã công ty","Tên công ty","Khối nghiệp vụ"][index],["MONTH"])),
 ...Array.from({length:7},(_,index)=>sums("DEPARTMENT_DEEP"+index,index===0?"Công ty":"Phòng ban cấp "+index,["MONTH"])),
];

// Core attendance keywords follow the observed Trial table contracts. Tenant codes
// (leave types, locations, salary types) are supplied separately from scoped data.
export const ATTENDANCE_KEYWORDS: AttendanceKeyword[] = [
  ...limitKeywords,
  sums("CHECK_FIRST","Chốt đầu tiên",["DATES"]),
  sums("CHECK_END","Chốt cuối cùng",["DATES"]),
  sums("CHECK_LEAVE_START","Thời gian bắt đầu xin nghỉ",["DATES"]),
  sums("CHECK_LEAVE_END","Thời gian kết thúc xin nghỉ",["DATES"]),
  sums("LEAVE_TIME","Thời gian xin nghỉ",["DATES"]),
  sums("LEAVE_TIME_ATT","Thời gian xin nghỉ có công",["DATES"]),
  sums("LEAVE_TIME_NOATT","Thời gian xin nghỉ không công",["DATES"]),
  sums("CHECKINOUT_REASON","Nguồn chốt vân tay",sd),
  sums("WORKDAY_ON_REAL","Công thực thế đi làm",["DATES"]),
  sums("HOUR_OVERTIME_NIGHT","Giờ làm thêm ban đêm của ca liền ngày hôm trước",["DATES"]),
  sums("HOUR_OVERTIME_LIGHT","Giờ làm thêm ban ngày của ca liền ngày hôm trước",["DATES"]),
  sums("BREAKTIME_WORKHOUR","Số giờ đã làm việc trong giờ nghỉ giữa ca",["SHIFTS"]),
  sums("WORKHOUR_PASS","Số giờ được tính của đơn chế độ trong ca",["SHIFTS"]),
  sums("LEAVE_WORKHOUR_NIGHT","Số giờ ban đêm được tính công của đơn xin nghỉ",["SHIFTS"]),
  sums("LEAVE_DATA","Dữ liệu nghỉ",["SHIFTS"]),
  sums("DIFFTIME_PREV","Khoảng cách giữa ca trước tới ca hiện tại",["SHIFTS"]),
  sums("DIFFTIME_NEXT","Khoảng cách giữa ca trước tới hiện tại tới ca sau",["SHIFTS"]),
  sums("JOB_DATE_WORK","Số ngày tính từ này vào trừ đi CN",["MONTH"]),
  sums("NUMBER_DEPENDENT","Số người phụ thuộc",["MONTH"]),
  sums("OVERTIME_DETAIL_ID","ID bản ghi giờ làm thêm",["OVERTIMES"]),
  sums("GPS_LOCATION","Địa điểm chấm công",["OVERTIMES"]),
  sums("NOTE","Mô tả",["OVERTIMES"]),
  sums("FURLOUGH_OPEN","Số phép đầu kì",["MONTH"]),
  sums("FURLOUGH_USED","Số phép đã dùng",["MONTH"]),
  sums("FURLOUGH_CLOSED","Số phép cuối kỳ",["MONTH"]),
  sums("FURLOUGH_YEAR_OPEN","Tổng phép năm",["MONTH"]),
  sums("FURLOUGH_YEAR_USED","Số phép năm đã dùng",["MONTH"]),
  sums("FURLOUGH_YEAR_CLOSED","Số phép năm cuối kỳ",["MONTH"]),
  sums("BONUS_MONEY","Tiền khen thưởng",["MONTH"]),
  sums("PENALTY_MONEY","Tiền vi phạm",["MONTH"]),
  sums("PENALTY_DESC","Lý do vi phạm",["MONTH"]),
  sums("PENALTY_MONEY_DEPART","Tiền vi phạm theo phòng ban",["MONTH"]),
  sums("WELFARE_MONEY","Tiền phúc lợi",["MONTH"]),
  sums("FULL_CHECKINOUT","Không cần chốt vân tay",["MONTH"]),
  sums("DEPARTMENT_MAIN","Tên phòng ban cha",["MONTH"]),
  sums("DATE_END_PROBATION","Ngày kết thúc thử việc",["MONTH"]),
  sums("CONTRACT_TITLE","Tên hợp đồng",["MONTH"]),
  sums("CONTRACT_DURATION","Thời hạn hợp đồng",["MONTH"]),
  sums("CONTRACT_HOUR","Giờ làm việc trên hợp đồng",["MONTH"]),
  sums("RELDATE_JOIN","Ngày ký hợp đồng lao động chính thức",["MONTH"]),
  sums("TOTAL_WORKHOUR","Tổng số giờ làm việc",["MONTH"],{MONTH:"SUM(DATES!WORKHOUR)"}),
  sums("TOTAL_WORKHOUR_SHIFT","Tổng giờ làm việc theo ca",["MONTH"],{MONTH:"SUM(SHIFTS!WORKHOUR)"}),
  sums("SALARY_REAL","Lương vị trí",["MONTH"]),
  sums("SALARY_PREMIUM","Lương đóng bảo hiểm",["MONTH"]),
  sums("SALARY_ALLOW","Lương phụ cấp",["MONTH"]),
  sums("SALARY_ALLOW_TAX","Lương phụ cấp tính thuế",["MONTH"]),
  sums("SALARY_ALLOW_NO_TAX","Lương phụ cấp không tính thuế",["MONTH"]),
  ...Object.entries({...monthSourceLabels,...profileLabels}).map(([key,label])=>sums(key,label,["MONTH"])),
  sums("DATE_CHANGE_SALARY","Ngày tăng lương",["MONTH"]),
  sums("SALARY_TYPE_CB","Lương cơ bản gross",["MONTH"]),
  sums("SALARY_TYPE_NET","Lương cơ bản net",["MONTH"]),
  sums("SALARY_TYPE_P1","Lương P1",["MONTH"]),
  sums("COMPENSATORY_BEGIN","Số nghỉ bù đầu kì",["MONTH"]),
  sums("COMPENSATORY_USE","Số nghỉ bù đã dùng",["MONTH"]),
  sums("COMPENSATORY_ADD","Số nghỉ bù giờ thêm",["MONTH"]),
  sums("COMPENSATORY_REST","Số nghỉ bù cuối kỳ",["MONTH"]),
  sums("DATE", "Ngày", all), sums("WEEKDAY", "Thứ trong tuần (2–8)", sdo),
  sums("HOLIDAY", "Ngày nghỉ lễ (1/0)", sdo), sums("IS_HOLIDAY", "Ngày nghỉ lễ, kể cả khi không phân ca", ["DATES"]),
  sums("LEAVEDAY", "Ngày nghỉ tuần (1/0)", sdo), sums("DAY_OFF", "Ngày nghỉ bù, sự kiện", ["DATES"]),
  sums("IS_MAIN", "Ca chính (1/0)", ["SHIFTS"]), sums("IS_AUTO", "Ca tự động phân (1/0)", ["SHIFTS"]),
  sums("IS_MANUAL_DATE", "Chấm công trực tiếp theo ngày (1/0)", ["SHIFTS"]), sums("IS_MANUAL", "Chấm công trực tiếp (1/0)", ["DATES", "MONTH"]),
  sums("IS_OVERDAY", "Ca qua ngày (1/0)", ["SHIFTS"]), sums("IS_CHECKINOUT_AUTO", "Ca tự động chấm công (1/0)", ["SHIFTS"]),
  sums("IS_CHECKOUT_AUTO", "Ca tự động chốt về (1/0)", ["SHIFTS"]), sums("REQUIRED_CHECK_BREAK", "Bắt buộc chốt giữa ca (1/0)", ["SHIFTS"]),
  sums("SHIFT_ID", "ID ca", ["SHIFTS"]), sums("CODE", "Mã ca", ["SHIFTS"]), sums("NAME", "Tên ca", ["SHIFTS"]),
  sums("START", "Giờ bắt đầu", ["SHIFTS", "OVERTIMES", "MEETINGS"]), sums("END", "Giờ kết thúc", ["SHIFTS", "OVERTIMES", "MEETINGS"]),
  sums("TIME_START", "Ngày giờ bắt đầu", ["SHIFTS", "OVERTIMES", "MEETINGS", "MISSIONS"]), sums("TIME_END", "Ngày giờ kết thúc", ["SHIFTS", "OVERTIMES", "MEETINGS", "MISSIONS"]),
  sums("START_LEAVE", "Giờ bắt đầu nghỉ", ["SHIFTS"]), sums("END_LEAVE", "Giờ kết thúc nghỉ", ["SHIFTS"]),
  sums("BREAK_START", "Giờ nghỉ giữa ca", ["SHIFTS"]), sums("BREAK_END", "Giờ kết thúc nghỉ giữa ca", ["SHIFTS"]),
  sums("TOTAL_HOUR", "Tổng giờ làm của ca", ["SHIFTS"]), pair("TOTAL_WORKDAY", "Tổng số công của ca"),
  sums("WORKDAY", "Số công làm việc", ["SHIFTS", "DATES", "OVERTIMES", "MONTH"], { OVERTIMES: "ROUND(WORKHOUR/8,4)", DATES: "CAL_WORKDAY - CAL_WORKDAY_LATE - CAL_WORKDAY_SOON - CAL_WORKDAY_NO_CHECKINOUT - CAL_WORKDAY_LEAVE_NOREASON", MONTH: "SUM(DATES!WORKDAY)" }),
  sums("WORKHOUR", "Số giờ làm việc", ["SHIFTS", "DATES", "OVERTIMES", "MONTH"], { DATES: "SUMIFS(SHIFTS!WORKHOUR,SHIFTS!DATE,DATE) + SUMIFS(OVERTIMES!WORKHOUR,OVERTIMES!DATE,DATE)", MONTH: "SUM(DATES!WORKHOUR)" }),
  sums("WORKMINUTE", "Số phút làm việc", ["SHIFTS", "DATES", "OVERTIMES"]),
  pair("REAL_WORKHOUR", "Giờ làm việc thực tế"), pair("REAL_WORKMINUTE", "Phút làm việc thực tế"),
  pair("WORKHOUR_NIGHT", "Giờ làm việc ban đêm"), pair("WORKHOUR_LIGHT", "Giờ làm việc ban ngày"),
  {...pair("OUTSIDE_MINUTE", "Phút ra ngoài trong ca"),scopes:[...sdm,"OVERTIMES"] as const}, pair("LATE_MINUTE", "Số phút đi muộn"), pair("SOON_MINUTE", "Số phút về sớm"),
  pair("LATE_SECOND", "Số giây đi muộn"), pair("SOON_SECOND", "Số giây về sớm"),
  sums("LATE", "Số lần đi muộn", ["DATES", "MONTH"], { DATES: 'COUNTIFS(SHIFTS!LATE_MINUTE,">0",SHIFTS!DATE,DATE)', MONTH: 'COUNTIF(DATES!LATE_MINUTE,">0")' }),
  sums("SOON", "Số lần về sớm", ["DATES", "MONTH"], { DATES: 'COUNTIFS(SHIFTS!SOON_MINUTE,">0",SHIFTS!DATE,DATE)', MONTH: 'COUNTIF(DATES!SOON_MINUTE,">0")' }),
  sums("TOTAL_SHIFT", "Số ca", ["DATES", "MONTH"], { DATES: "COUNTIF(SHIFTS!DATE,DATE)", MONTH: "COUNT(SHIFTS!WORKDAY)" }),
  sums("PAID_LEAVE_UNITS", "Công nghỉ hưởng lương", sd), sums("STATUS", "Trạng thái tính công", sd),
  ...["LEAVE", "LEAVE_P", "LEAVE_NOREASON", "LEAVE_WORKHOUR", "LEAVE_WORKDAY", "LEAVE_NOWORKHOUR", "LEAVE_NOWORKDAY", "OFF_TIME", "ADVANCE_WORKDAY"].map((key, i) => pair(key, ["Công nghỉ", "Công nghỉ phép", "Công nghỉ không lý do", "Giờ nghỉ có công", "Công nghỉ có công", "Giờ nghỉ không công", "Công nghỉ không công", "Giờ vắng mặt không lương", "Công tạm ứng"][i])),
  pair("NO_CHECKINOUT", "Số lần quên chốt", "NO_CHECKINOUT_NUMBER"),
  sums("NO_CHECKIN", "Không có chốt đến (1/0)", ["SHIFTS"]), sums("NO_CHECKOUT", "Không có chốt về (1/0)", ["SHIFTS"]),
  sums("CHECKIN", "Thời gian chốt đến", sdo), sums("CHECKOUT", "Thời gian chốt về", sdo),
  sums("TIMECHECKIN", "Giờ chốt đến", ["SHIFTS"]), sums("TIMECHECKOUT", "Giờ chốt về", ["SHIFTS"]),
  sums("NOTES", "Ghi chú ca", ["SHIFTS"]), sums("DESC", "Ghi chú ngày/làm thêm", ["DATES", "OVERTIMES"]),
  sums("WORKDAY_BONUS", "Công được hưởng ngày nghỉ lễ", ["DATES"]), sums("WORKHOUR_BONUS", "Giờ được hưởng ngày nghỉ lễ", ["DATES"]), sums("WORKMINUTE_BONUS", "Phút được hưởng ngày nghỉ lễ", ["DATES"]),
  sums("CAL_WORKDAY", "Công làm việc thực tính", ["SHIFTS", "DATES", "OVERTIMES", "MONTH"], { SHIFTS: "WORKDAY", OVERTIMES: "(IF(MONTH!UNIT_BLOCK,MONTH!UNIT_BLOCK,1))*(WORKHOUR/8)", DATES: "CAL_WORKDAY_SHIFT + CAL_WORKDAY_HOLIDAY + CAL_WORKDAY_MISSION + CAL_WORKDAY_OVERTIME", MONTH: "SUM(DATES!WORKDAY)" }),
  sums("CAL_WORKHOUR", "Giờ làm việc thực tính", ["SHIFTS", "DATES", "OVERTIMES", "MONTH"], { SHIFTS: "WORKHOUR", OVERTIMES: "WORKHOUR", DATES: "CAL_WORKHOUR_SHIFT + CAL_WORKHOUR_OVERTIME + CAL_WORKHOUR_HOLIDAY + CAL_WORKHOUR_MISSION", MONTH: "SUM(DATES!CAL_WORKHOUR)" }),
  sums("CAL_WORKMINUTE", "Phút làm việc thực tính", ["SHIFTS", "DATES", "OVERTIMES", "MONTH"], { SHIFTS: "WORKMINUTE", OVERTIMES: "WORKMINUTE", DATES: "CAL_WORKMINUTE_SHIFT + CAL_WORKMINUTE_OVERTIME + CAL_WORKMINUTE_HOLIDAY + CAL_WORKMINUTE_MISSION", MONTH: "SUM(DATES!CAL_WORKMINUTE)" }),
  sums("CAL_MEALDAY", "Công ăn", ["SHIFTS", "DATES", "OVERTIMES", "MONTH"], { DATES: "SUMIFS(SHIFTS!CAL_MEALDAY,SHIFTS!DATE,DATE)+CAL_MEALDAY_OVERTIME", MONTH: "SUM(DATES!CAL_MEALDAY)" }),
  ...["WORKDAY", "WORKHOUR", "WORKMINUTE"].flatMap((unit, i) => [
    sums(`CAL_${unit}_SHIFT`, ["Công theo ca", "Giờ theo ca", "Phút theo ca"][i], ["DATES", "MONTH"], { DATES: `SUMIFS(SHIFTS!CAL_${unit},SHIFTS!DATE,DATE)`, MONTH: `SUM(DATES!CAL_${unit}_SHIFT)` }),
    sums(`CAL_${unit}_HOLIDAY`, ["Công lễ", "Giờ lễ", "Phút lễ"][i], ["DATES", "MONTH"], { DATES: `${unit}_BONUS`, MONTH: `SUM(DATES!CAL_${unit}_HOLIDAY)` }),
    sums(`CAL_${unit}_MISSION`, ["Công công tác", "Giờ công tác", "Phút công tác"][i], ["DATES", "MONTH"], {MONTH:`SUM(DATES!CAL_${unit}_MISSION)`}),
    sums(`CAL_${unit}_OVERTIME`, ["Công làm thêm", "Giờ làm thêm", "Phút làm thêm"][i], ["DATES", "MONTH"], { DATES: `SUMIFS(OVERTIMES!CAL_${unit},OVERTIMES!DATE,DATE)`, MONTH: `SUM(DATES!CAL_${unit}_OVERTIME)` }),
  ]),
  sums("CAL_MEALDAY_SHIFT", "Công ăn theo ca", ["MONTH"], { MONTH: "SUM(SHIFTS!CAL_MEALDAY)" }),
  sums("CAL_MEALDAY_OVERTIME", "Công ăn làm thêm", ["DATES", "MONTH"], { DATES: "SUMIFS(OVERTIMES!CAL_MEALDAY,OVERTIMES!DATE,DATE)", MONTH: "SUM(DATES!CAL_MEALDAY_OVERTIME)" }),
  ...["FINE", "WORKDAY"].flatMap(type => ["LATE", "SOON", "LEAVE_NOREASON", "NO_CHECKINOUT"].map((suffix, i) => pair(`CAL_${type}_${suffix}`, `${type === "FINE" ? "Tiền" : "Công"} phạt ${["đi muộn", "về sớm", "nghỉ không lý do", "quên chốt"][i]}`))),
  sums("CAL_FINE", "Tổng tiền phạt chấm công", ["MONTH"], { MONTH: "CAL_FINE_LATE + CAL_FINE_SOON + CAL_FINE_LEAVE_NOREASON + CAL_FINE_NO_CHECKINOUT" }),
  sums("OVERTIME_MINUTES", "Phút làm thêm đã duyệt", ["OVERTIMES", "DATES"]), sums("NIGHT", "Làm thêm ban đêm (1/0)", ["OVERTIMES"]),
  ...["NORMAL", "DAYOFF", "HOLIDAY"].flatMap((type, i) => ["LIGHT", "NIGHT"].map((time, j) => sums(`OVERTIME_${type}_${time}`, `Giờ làm thêm ${["ngày thường", "ngày nghỉ tuần", "ngày lễ"][i]} ${j ? "ban đêm" : "ban ngày"}`, ["DATES", "MONTH"], { DATES: `SUMIFS(OVERTIMES!CAL_WORKHOUR,OVERTIMES!DATE,DATE,OVERTIMES!NIGHT,${j}${i === 2 ? "" : `,OVERTIMES!LEAVEDAY,${i}`},OVERTIMES!HOLIDAY,${i === 2 ? 1 : 0})`, MONTH: `SUM(DATES!OVERTIME_${type}_${time})` }))),
  sums("ROW_COUNT", "Một bản ghi nguồn", ["MEETINGS", "MISSIONS", "CHECKINOUTS"]),
  sums("APPROVED_MINUTE", "Phút vắng mặt đăng ký đã duyệt", ["MEETINGS"]), sums("APPROVED_HOUR", "Giờ vắng mặt đăng ký đã duyệt", ["MEETINGS"]),
  sums("REASON", "Lý do vắng mặt", ["MEETINGS","CHECKINOUTS","OVERTIMES"]),
  sums("OFF_HOUR", "Giờ vắng mặt, đã trừ nghỉ giữa ca", ["MEETINGS"]), sums("HAS_SALARY", "Vắng mặt được tính lương (1/0)", ["MEETINGS"]), sums("HAS_PENALTY", "Vắng mặt bị phạt (1/0)", ["MEETINGS"]),
  sums("MISSIONDAY", "Ngày công tác", sd),
  sums("MISSION_HOUR", "Giờ công tác", ["DATES"]),
  sums("MISSION_MINUTE", "Phút công tác", ["DATES"]),
  sums("MISSION_MONEY", "Phụ phí công tác", ["DATES"]),
  sums("MISSION_REASON", "Lý do công tác", ["DATES"]),
  sums("ADDRESS", "Địa điểm", ["MISSIONS","CHECKINOUTS"]),
  sums("MONEY", "Tiền phụ phí", ["MISSIONS"]),
  sums("REASONS_FOR_WORK", "Lý do công tác", ["MISSIONS"]),
  sums("MISSION_ATTENDANCE", "Yêu cầu chốt công tác", ["DATES"]),
  sums("IS_WORK_ABROAD", "Trạng thái công tác nước ngoài", ["MISSIONS"]),
  sums("MISSION_ID", "ID đơn công tác", ["MISSIONS"]), sums("DATE_START", "Ngày bắt đầu", ["MISSIONS", "MONTH"]), sums("DATE_END", "Ngày kết thúc", ["MISSIONS", "MONTH"]),
  sums("HOUR", "Giờ công tác", ["MISSIONS"]), sums("REAL_HOUR", "Giờ công tác thực tế", ["MISSIONS"]),
  sums("TIME", "Giờ chốt công", ["CHECKINOUTS"]), sums("TYPE", "Loại chốt", ["CHECKINOUTS"]), sums("DIRECTION", "Chiều vào/ra", ["CHECKINOUTS"]), sums("MACHINE_CODE", "Mã máy chấm công", ["CHECKINOUTS"]),
  ...["PERSONNEL_ID", "PERSONNEL_CODE", "PERSONNEL_NAME", "ATTENDANCE_CODE", "DEPARTMENT_ID", "DEPARTMENT_NAME", "DEPARTMENT_CODE", "POSITION_ID", "POSITION_TITLE", "JOB_TITLE_ID", "JOB_TITLE", "PERSONNEL_LEVEL", "JOB_STATUS", "DATE_JOIN", "DATE_REAL", "JOB_DATE_OUT", "YEAR_JOIN", "MONTH_SET", "YEAR_SET", "UNIT_BLOCK", "CONTRACT_CODE", "CONTRACT_TYPE_ID", "CONTRACT_TYPE", "CONTRACT_DATE_START", "CONTRACT_DATE_FINISH", "CONTRACT_WORK_TYPE", "WORK_PLACE"].map((key, i) => sums(key, ["ID nhân sự", "Mã nhân sự", "Họ tên", "Mã chấm công", "ID phòng ban", "Phòng ban", "Mã phòng ban", "ID vị trí", "Vị trí", "ID chức vụ", "Chức vụ", "Cấp bậc", "Trạng thái nhân sự", "Ngày vào làm", "Ngày chính thức", "Ngày nghỉ việc", "Thâm niên (năm)", "Tháng", "Năm", "Block công", "Mã hợp đồng", "ID loại hợp đồng", "Loại hợp đồng", "Ngày bắt đầu hợp đồng", "Ngày hết hạn hợp đồng", "Hình thức làm việc", "Nơi làm việc"][i], ["MONTH"])),
  ...observedAttendanceKeywords,
  sums("STANDARD_WORKDAY", "Công chuẩn theo nhóm", ["MONTH"]), sums("NUMBER_WORKDAY_AUTO", "Công chuẩn tự động", ["MONTH"], { MONTH: "STANDARD_WORKDAY" }), sums("NUMBER_WORKDAY", "Công chuẩn", ["MONTH"], { MONTH: "NUMBER_WORKDAY_AUTO" }),
  ...["DAY", "SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SATURDAY_ODD", "SATURDAY_EVEN", "FULL_WEEK"].map((key, i) => sums(`TOTAL_${key}`, ["Số ngày trong kỳ", "Số Chủ nhật", "Số thứ Hai", "Số thứ Ba", "Số thứ Tư", "Số thứ Năm", "Số thứ Sáu", "Số thứ Bảy", "Số thứ Bảy tuần lẻ", "Số thứ Bảy tuần chẵn", "Số tuần nguyên"][i], ["MONTH"])),
].map(keyword=>["CONTRACT_TYPE_ID","CONTRACT_TYPE","JOB_STATUS"].includes(keyword.key)?{...keyword,scopes:keyword.key==="JOB_STATUS"?["DATES","MONTH"] as const:["SHIFTS","DATES","MONTH"] as const}:keyword);

// Punch times are text. 1Office has no result type outside the monthly table.
export const CLOCK_TARGETS = new Set(["CHECKIN", "CHECKOUT", "TIMECHECKIN", "TIMECHECKOUT"]);
// AT-68. Source fields that 1Office also lets a template replace, per table.
const sourceTargets: Partial<Record<AttendanceFormulaTable, ReadonlySet<string>>> = {
  MONTH: new Set([...Array.from({ length: 7 }, (_, i) => "DEPARTMENT_DEEP" + i), "SALARY_PREMIUM", "SALARY_ALLOW", "SALARY_ALLOW_TAX", "SALARY_ALLOW_NO_TAX", "DEDUCT_PRIVATE", "TAX_PERSON"]),
  DATES: new Set(["MISSIONDAY", "MISSION_HOUR", "MISSION_MINUTE", "MISSION_MONEY"]),
  SHIFTS: new Set(["WORKHOUR_PASS", ...CLOCK_TARGETS, "DIFFTIME_PREV", "DIFFTIME_NEXT"]),
};
export function formulaTargetScopes(item: Pick<AttendanceKeyword, "key" | "scopes" | "defaults">): AttendanceFormulaTable[] {
  if (item.key.startsWith("LEAVE_TYPE_")) return item.key.length <= 40 && item.scopes.includes("MONTH") ? ["MONTH"] : [];
  return item.scopes.filter(scope => item.key.startsWith("CAL_") || item.defaults || sourceTargets[scope]?.has(item.key));
}
const targetIds = new Set(ATTENDANCE_KEYWORDS.flatMap(item => formulaTargetScopes(item).map(scope => scope + "!" + item.key)));
export const isFormulaTarget = (scope: AttendanceFormulaTable, key: string) =>
  targetIds.has(scope + "!" + key) || scope === "MONTH" && /^LEAVE_TYPE_[A-Z0-9_]+$/.test(key);
