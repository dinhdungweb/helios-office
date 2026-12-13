import type {TemplateKeyword} from "./attendance-template-types";
type Documentation={label?:string;defaultValue?:string;example?:string;description?:string};
// Presentation metadata observed in Trial's dictionary; it never supplies values to the calculator.
const sourceDocs:Record<string,Documentation>={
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
 SHIFTS:["WEEKDAY","HOLIDAY","LEAVEDAY","IS_MAIN","IS_AUTO","IS_MANUAL_DATE","IS_OVERDAY","IS_CHECKINOUT_AUTO","IS_CHECKOUT_AUTO","REQUIRED_CHECK_BREAK","SHIFT_ID","CODE","NAME","DATE","START","END","TIME_START","TIME_END"],
 MEETINGS:["START","END","TIME_START","TIME_END","OFF_HOUR","DATE","HAS_PENALTY","REASON","HAS_SALARY"],
 MISSIONS:["MISSION_ID","TIME_START","DATE_START","TIME_END","DATE_END","ADDRESS","MONEY","HOUR","REAL_HOUR","IS_WORK_ABROAD","REASONS_FOR_WORK"]
};
export function keywordDocumentation(keyword:TemplateKeyword,scope:string):Documentation{
 const doc=sourceDocs[scope+"!"+keyword.key]??(["SHIFTS","DATES"].includes(scope)?sourceDocs[keyword.key]:undefined)??{};
 const formula=keyword.defaults?.[scope];
 return {...doc,...(formula?{defaultValue:formula.startsWith("=")?formula:"="+formula}:{}),description:doc.description??(keyword.key.startsWith("LEAVE_TYPE_")?"Loại nghỉ trong cấu hình công ty":undefined)};
}
export function orderedTemplateKeywords(keywords:TemplateKeyword[],scope:string){
 const keys=order[scope]??[],rank=(key:string)=>{const index=keys.indexOf(key);return index<0?keys.length:index;};
 return keywords.filter(keyword=>keyword.scopes.includes(scope)).sort((a,b)=>rank(a.key)-rank(b.key));
}
