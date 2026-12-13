import type {TemplateKeyword} from "./attendance-template-types";
type Documentation={label?:string;defaultValue?:string;example?:string;description?:string};
// Presentation metadata observed in Trial's dictionary; it never supplies values to the calculator.
const sourceDocs:Record<string,Documentation>={
 "MONTH!BONUS_MONEY":{example:"10,000,000",description:"Số tiền mà nhân viên được khen thưởng"},
 "MONTH!PENALTY_MONEY":{example:"1,000,000",description:"Số tiền mà nhân viên vi phạm trong tháng"},
 "MONTH!PENALTY_DESC":{description:"Lý do mà nhân viên vi phạm trong tháng"},
 "MONTH!PENALTY_MONEY_DEPART":{example:"1,000,000",description:"Số tiền mà nhân viên vi phạm trong tháng theo phòng ban"},
 "MONTH!WELFARE_MONEY":{example:"1,000,000",description:"Số tiền phúc lợi trong tháng"},
 "MONTH!FULL_CHECKINOUT":{example:"0|1",description:"Trả lại 1 nếu không bắt buộc chốt vân tay, 0 nếu ngược lại"},
 "MONTH!DEPARTMENT_MAIN":{example:"Kinh doanh",description:"Tên phòng ban cha của nhân sự"},
 "MONTH!DATE_END_PROBATION":{example:"20/02/2023",description:"Ngày nhân sự kết thúc thử việc"},
 "MONTH!CONTRACT_TITLE":{example:"Hợp đồng lao động 6 tháng",description:"Tên loại hợp đồng"},
 "MONTH!CONTRACT_HOUR":{example:"Y-m-d"},
 "MONTH!CONTRACT_DURATION":{example:"6 tháng || 1 năm || Vô thời hạn"},
 "MONTH!RELDATE_JOIN":{description:"Trả lại ngày ký hợp đồng lao động chính thức của nhân sự"},
 "MONTH!TOTAL_WORKHOUR":{defaultValue:"0",example:"0.5",description:"Tổng số giờ làm việc do hệ thống tính"},
 "MONTH!TOTAL_WORKHOUR_SHIFT":{defaultValue:"0",example:"23",description:"Giờ làm việc theo ca"},
 "MONTH!SALARY_PREMIUM":{example:"3210000",description:"Trả lại lương đóng bảo hiểm của nhân sự"},
 "MONTH!SALARY_ALLOW":{description:"Trả lại lương phụ cấp của nhân sự"},
 "MONTH!SALARY_ALLOW_TAX":{description:"Trả lại lương phụ cấp tính thuế của nhân sự"},
 "MONTH!SALARY_ALLOW_NO_TAX":{description:"Trả lại lương phụ cấp không tính thuế của nhân sự"},
 "MONTH!DATE_CHANGE_SALARY":{example:"12/31/2022",description:"Ngày tăng lương"},
 "MONTH!SALARY_REAL":{example:"5000000",description:"Trả lại lương vị trí của nhân sự"},
 "MONTH!SALARY_TYPE_NET":{defaultValue:"0",example:"500000",description:"Trả lại số tiền của lương cơ bản net"},
 "MONTH!SALARY_TYPE_CB":{defaultValue:"0",example:"500000",description:"Trả lại số tiền của lương cơ bản gross"},
 "MONTH!SALARY_TYPE_P1":{defaultValue:"0",example:"500000",description:"Trả lại số tiền của lương p1"},
 "MONTH!COMPENSATORY_BEGIN":{defaultValue:"0",description:"Số nghỉ bù đầu kì"},
 "MONTH!COMPENSATORY_USE":{defaultValue:"0",description:"Số nghỉ bù đã dùng"},
 "MONTH!COMPENSATORY_ADD":{defaultValue:"0",description:"Số nghỉ bù giờ thêm"},
 "MONTH!COMPENSATORY_REST":{defaultValue:"0",description:"Số nghỉ bù cuối kỳ"},
 WEEKDAY:{defaultValue:"2,3,4,5,6,7,8",description:"Thứ của ngày đang tính toán"},
 HOLIDAY:{example:"0|1",description:"Trả lại 1 nếu ca rơi vào ngày lễ, 0 nếu ngược lại"},
 LEAVEDAY:{example:"0|1",description:"Trả lại 1 nếu ca rơi vào ngày nghỉ tuần, 0 nếu ngược lại"},
 IS_MAIN:{defaultValue:"0",example:"0|1",description:"Trả lại 1 nếu ca là ca chính, 0 nếu ngược lại"},
 IS_AUTO:{defaultValue:"0",example:"0|1",description:"Trả lại 1 nếu ca là ca tự động phân, 0 nếu ngược lại"},
 IS_MANUAL_DATE:{example:"0|1",description:"Chấm công trực tiếp theo ngày, không qua tính toán"},
 IS_OVERDAY:{defaultValue:"0",example:"0|1",description:"Trả lại 1 nếu ca qua ngày, 0 nếu ngược lại"},
 IS_CHECKINOUT_AUTO:{defaultValue:"0",example:"0|1",description:"Ca phần mềm tự động chấm công"},
 IS_CHECKOUT_AUTO:{defaultValue:"0",example:"0|1",description:"Ca phần mềm tự động checkout"},
 REQUIRED_CHECK_BREAK:{defaultValue:"0",example:"0|1",description:"Ca bắt buộc chốt giữa ca"},
 SHIFT_ID:{example:"1",description:"ID của ca"},CODE:{example:"HC1",description:"Mã ca"},NAME:{example:"Hành chính 1",description:"Tên ca"},
 WORKHOUR_OVER_NIGHT:{example:"23",description:"Giờ làm việc ban đêm của ca liền ngày hôm trước"},
 WORKHOUR_OVER_LIGHT:{example:"23",description:"Giờ làm việc ban ngày của ca liền ngày hôm trước"},
 WORKHOUR_TODAY_NIGHT:{label:"Số giờ làm việc ban đêm (hôm nay)",example:"23",description:"Trả về số giờ làm việc ban đêm (hôm nay)"},
 WORKHOUR_TODAY_LIGHT:{label:"Số giờ làm việc ban ngày (hôm nay)",example:"23",description:"Trả về số giờ làm việc ban ngày (hôm nay)"},
 WORKHOUR_NEXTDAY_NIGHT:{label:"Số giờ làm việc ban đêm (hôm sau)",example:"23",description:"Trả về số giờ làm việc ban đêm (hôm sau)"},
 WORKHOUR_NEXTDAY_LIGHT:{label:"Số giờ làm việc ban ngày (hôm sau)",example:"23",description:"Trả về số giờ làm việc ban ngày (hôm sau)"},
 "SHIFTS!WORKHOUR_NB":{label:"Số giờ tính nghỉ bù trong ca",defaultValue:"0",example:"0.5",description:"Số giờ tính nghỉ bù trong ca"},
 "OVERTIMES!WORKHOUR_NB":{label:"Số giờ làm thêm quy ra nghỉ bù",example:"2.5",description:"Số giờ làm thêm quy ra nghỉ bù"},
 "SHIFTS!CAL_WORKHOUR_NB":{description:"Giờ làm bù thực tính"},
 "OVERTIMES!CAL_WORKHOUR_NB":{description:"Giờ làm bù thực tính"},
 "MEETINGS!START":{label:"Từ giờ"},
 "MEETINGS!END":{label:"Đến giờ"},
 "MEETINGS!TIME_START":{label:"Từ giờ"},
 "MEETINGS!TIME_END":{label:"Đến giờ"},
 "MEETINGS!DATE":{label:"Ngày vắng mặt",defaultValue:"Y-m-d"},
 "MEETINGS!OFF_HOUR":{label:"Số giờ vắng mặt",defaultValue:"0",description:"Đã trừ đi giờ nghỉ, khoảng nghỉ bất thường"},
 "MEETINGS!HAS_PENALTY":{label:"Lý do bị phạt",defaultValue:"0|1",description:"Lý do vắng có bị phạt hay không"},
 "MEETINGS!HAS_SALARY":{label:"Được tính lương",defaultValue:"0",description:"Trả lại 0 hoặc 1"},
 "CHECKINOUTS!TYPE":{example:"MACHINE | APP | GPS",description:"MACHINE: chốt từ máy chấm công, APP: chốt ghi nhận từ đơn được duyệt, GPS: chốt ghi nhận từ điện thoại"},
 "MISSIONS!MISSION_ID":{defaultValue:"1"}
};
const order:Record<string,string[]>={
 MONTH:[
  "PERSONNEL_ID","PERSONNEL_CODE","PERSONNEL_NAME","CONTRACT_CODE","ATTENDANCE_CODE","POSITION_TITLE","POSITION_ROOT_TITLE","POSITION_ROOT_ID","POSITION_ID","JOB_TITLE","JOB_STATUS","JOB_TITLE_ID",
  "DEPARTMENT_CODE",...Array.from({length:7},(_,i)=>"DEPARTMENT_DEEP"+i),"DEPARTMENT_ROOT_NAME","DEPARTMENT_ROOT_ID","DEPARTMENT_NAME","DEPARTMENT_FULLNAME","DEPARTMENT_MAIN","DEPARTMENT_ID","BRANCH_ID","BRANCH_NAME","COMPANY_ID","COMPANY_NAME","COMPANY_CODE","DEPART_BUSINESS","JOB_DATE_OUT","WORK_PLACE","FULL_CHECKINOUT","IS_MANUAL","NUMBER_WORKDAY_AUTO","NUMBER_WORKDAY",
  "SALARY_REAL","SALARY_PREMIUM","SALARY_ALLOW","SALARY_ALLOW_TAX","SALARY_ALLOW_NO_TAX","DATE_JOIN","YEAR_JOIN","DATE_REAL","RELDATE_JOIN","CONTRACT_TYPE_ID","CONTRACT_TYPE","CONTRACT_TITLE","CONTRACT_DURATION","CONTRACT_DATE_START","CONTRACT_DATE_FINISH","CONTRACT_HOUR","CONTRACT_WORK_TYPE","UNIT_BLOCK","MONTH_SET","YEAR_SET","DATE_START","DATE_END","DATE_CHANGE_SALARY",
  "TOTAL_DAY","TOTAL_SUNDAY","TOTAL_MONDAY","TOTAL_TUESDAY","TOTAL_WEDNESDAY","TOTAL_THURSDAY","TOTAL_FRIDAY","TOTAL_SATURDAY_ODD","TOTAL_SATURDAY_EVEN","TOTAL_FULL_WEEK","WORKHOUR","TOTAL_WORKHOUR","WORKHOUR_SHIFT","TOTAL_WORKHOUR_SHIFT","WORKDAY_SHIFT","WORKDAY_HOLIDAY","WORKDAY_MISSION","ADVANCE_WORKDAY","LATE","SOON","LATE_MINUTE","SOON_MINUTE","LEAVE_P","LEAVE_NOREASON","LEAVE_WORKHOUR","LEAVE_WORKDAY","LEAVE_NOWORKHOUR","LEAVE_NOWORKDAY","NO_CHECKINOUT","OFF_TIME",
  "CAL_WORKDAY","CAL_WORKHOUR","TOTAL_CAL_WORKHOUR","TOTAL_CAL_WORKDAY","CAL_WORKHOUR_NIGHT","CAL_WORKHOUR_LIGHT","CAL_WORKDAY_OVERTIME","WORKDAY_OVERTIME","CAL_WORKHOUR_OVERTIME","WORKHOUR_OVERTIME","CAL_WORKDAY_OVERTIME_NIGHT","WORKDAY_OVERTIME_NIGHT","CAL_WORKHOUR_OVERTIME_NIGHT","WORKHOUR_OVERTIME_NIGHT","CAL_HOUR_OVERTIME_HOLIDAY","CAL_HOUR_OVERTIME_LEAVEDAY","CAL_HOUR_OVERTIME_SHIFTDAY","CAL_MEALDAY_OVERTIME","CAL_MEALDAY_SHIFT","CAL_MEALDAY","CAL_FINE_LATE","CAL_FINE_SOON","CAL_FINE_LEAVE_NOREASON","CAL_FINE_NO_CHECKINOUT","CAL_FINE","CAL_WORKDAY_LATE","CAL_WORKDAY_SOON","CAL_WORKDAY_LEAVE_NOREASON","CAL_WORKDAY_NO_CHECKINOUT","WORKDAY_ON",
  "BONUS_MONEY","PENALTY_MONEY","PENALTY_DESC","PENALTY_MONEY_DEPART","WELFARE_MONEY","COMPENSATORY_BEGIN","COMPENSATORY_USE","COMPENSATORY_ADD","COMPENSATORY_REST","OVERTIME_NORMAL_LIGHT","OVERTIME_NORMAL_NIGHT","OVERTIME_DAYOFF_LIGHT","OVERTIME_DAYOFF_NIGHT","OVERTIME_HOLIDAY_LIGHT","OVERTIME_HOLIDAY_NIGHT",
  "DATE_END_PROBATION",...["SP","KD","NC","CTV","NET","CB","TG","P1","P2","P3","BYSHIFT","PIECEWORK","JOBWORK"].map(code=>"SALARY_TYPE_"+code)
 ],
 SHIFTS:["WEEKDAY","HOLIDAY","LEAVEDAY","IS_MAIN","IS_AUTO","IS_MANUAL_DATE","IS_OVERDAY","IS_CHECKINOUT_AUTO","IS_CHECKOUT_AUTO","REQUIRED_CHECK_BREAK","SHIFT_ID","CODE","NAME","DATE","START","END","TIME_START","TIME_END"],
 MEETINGS:["START","END","TIME_START","TIME_END","OFF_HOUR","DATE","HAS_PENALTY","REASON","HAS_SALARY"],
 MISSIONS:["MISSION_ID","TIME_START","DATE_START","TIME_END","DATE_END","ADDRESS","MONEY","HOUR","REAL_HOUR","IS_WORK_ABROAD","REASONS_FOR_WORK"]
};
export function keywordDocumentation(keyword:TemplateKeyword,scope:string):Documentation{
 if(scope==="MONTH"&&keyword.key.startsWith("SALARY_TYPE_")&&!sourceDocs["MONTH!"+keyword.key])
   return {defaultValue:"0",example:"500000",description:"Trả lại số tiền của "+keyword.label.toLocaleLowerCase("vi")};
 const doc=sourceDocs[scope+"!"+keyword.key]??(["SHIFTS","DATES"].includes(scope)?sourceDocs[keyword.key]:undefined)??{};
 // Trial displays zero for these totals while the engine derives their values.
 if(scope==="MONTH"&&(keyword.key==="TOTAL_WORKHOUR"||keyword.key==="TOTAL_WORKHOUR_SHIFT"))return doc;
 const formula=keyword.defaults?.[scope];
 return {...doc,...(formula?{defaultValue:formula.startsWith("=")?formula:"="+formula}:{}),description:doc.description??(keyword.key.startsWith("LEAVE_TYPE_")?"Loại nghỉ trong cấu hình công ty":undefined)};
}
export function orderedTemplateKeywords(keywords:TemplateKeyword[],scope:string){
 const keys=order[scope]??[],rank=(key:string)=>{const index=keys.indexOf(key);if(index>=0)return index;
   if(scope==="MONTH"){
     if(key.startsWith("SALARY_TYPE_"))return keys.length;
     if(key.startsWith("SALARY_ALLOW_"))return keys.length+1;
     if(key.startsWith("LEAVE_TYPE_"))return keys.length+2;
     if(key==="PERSONNEL_LEVEL")return keys.length+3;
   }
   return keys.length+4;};
 return keywords.filter(keyword=>keyword.scopes.includes(scope)).sort((a,b)=>rank(a.key)-rank(b.key));
}
