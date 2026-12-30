import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { CreateShiftDto } from "./shifts.dto";

export const shiftFields = [
  "Mã ca",
  "Tên ca",
  "Giờ vào",
  "Giờ ra",
  "Giờ nghỉ",
  "Kết thúc nghỉ",
  "Check in trước",
  "Check out sau",
  "Tổng giờ",
  "Tổng công",
  "Trạng thái",
  "Kiểu linh hoạt",
  "Linh hoạt sau checkin",
  "Linh hoạt trước checkin",
  "Qua ngày",
  "Tính thời gian đi muộn, về sớm giữa ca",
  "Giờ làm thêm giữa ca",
  "Bắt buộc chốt giữa ca",
  "Check in đầu ca sau",
  "Check out cuối ca đầu",
  "Ca tự động áp dụng cho nghỉ lễ",
  "Chấm công tự động",
  "Checkout tự động áp dụng cho vị trí",
  "Tự động nhận biết theo phòng ban, vị trí",
  "Tự động nhận ca",
  "Ghi chú",
  "Vị trí áp dụng cho checkout tự động",
  "Cấp bậc áp dụng cho checkout tự động",
  "Nhiều khoảng làm việc",
  "Tính giờ ca làm thêm theo ngày của ca chính",
  "Vị trí định vị",
  "Địa chỉ chấm Wifi",
  "Đối tượng áp dụng ca",
  "Tính toán lại phép dựa theo giờ linh hoạt",
  "Linh hoạt giờ vào nửa ca còn lại khi nghỉ nửa ca đầu",
  "Các thời gian làm thêm",
  "Các khoảng làm việc" // Append only. Saved import mappings store numeric IDs.
];

type Target = {id:string; name:string; code?:string};
export type ShiftImportTargets = {
  departments:Target[]; positions:Target[]; levels:Target[]; titles:Target[];
  locations:(Target & {type:string})[];
};
const fold = (s:string) => s.trim().toLocaleLowerCase("vi").normalize("NFC");
const matches = (row:Target,name:string)=>[row.name,row.code,row.id].some(v=>v && fold(v)===fold(name));

export function parseShiftLine(fields:number[], cells:string[], refs:ShiftImportTargets) {
  const cell=(i:number)=>{const v=cells[fields.indexOf(i)]?.trim()??"";return v==="--"?"":v};
  function fail(i:number,reason:string):never {throw new Error(shiftFields[i]+" "+reason);}
  function choice<T extends string>(i:number,values:Record<string,T>,fallback:T):T{
    const raw=fold(cell(i));
    if(!raw) return fallback;
    const pair=Object.entries(values).find(([label])=>fold(label)===raw);
    return pair?.[1]??fail(i,"không hợp lệ.");
  }
  function flag(i:number, fallback=false){
    const raw=fold(cell(i));
    if(!raw)return fallback;
    if(["1","true","có","hoạt động","x"].includes(raw))return true;
    if(["0","false","không","không hoạt động"].includes(raw))return false;
    return fail(i,"cần giá trị Có hoặc Không.");
  }
  function number(i:number,raw=cell(i)){
    const text=raw.replace(",",".");
    if(!/^\d+(\.\d+)?$/.test(text))fail(i,"cần giá trị số.");
    return Number(text);
  }
  function clock(i:number,raw=cell(i)){
    const match=/^([01]?\d|2[0-3]):([0-5]\d)(?::00)?$/.exec(raw.trim());
    if(match)return Number(match[1])*60+Number(match[2]);
    if(/^0([.,]\d+)?$/.test(raw)&&Math.round(number(i,raw)*1440)<1440)return Math.round(number(i,raw)*1440);
    return fail(i,"cần giờ HH:MM.");
  }
  const optional=(i:number)=>cell(i)?clock(i):null;
  const split=(i:number)=>cell(i).split(/[;|\n]/).map(s=>s.trim()).filter(Boolean);
  const named=(i:number, list:Target[])=>split(i).map(label=>{
    const found=list.filter(v=>matches(v,label));
    return found.length===1?found[0].id:fail(i,"không tìm thấy duy nhất một đối tượng cho "+label);
  });
  if(!cell(0))fail(0,"không được trống.");
  if(!cell(1))fail(1,"không được trống.");
  if(!cell(9))fail(9,"không được trống.");
  const multi=flag(28), starts=split(2),ends=split(3),units=split(9);
  const details = cell(36).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if (details.length) {
    if (!multi || details.length < 2 || details.length > 6 || starts.length !== 1 || ends.length !== 1 || units.length !== 1)
      fail(36,"cần từ 2 đến 6 khoảng với giờ vào, giờ ra và tổng công của cả ca.");
  } else if(!starts.length || starts.length!==ends.length || starts.length!==units.length || multi!==(starts.length>1))
    fail(2,"và giờ ra, tổng công cần đủ từng khoảng, phân cách bằng dấu |.");
  const parts = details.length ? details.map(raw => {
    const match = /^-\s*(\d\d?:\d\d)-(\d\d?:\d\d) \| Qua ngày: (Có|Không) \| Tổng giờ: ([\d.,]+) \| Số công: ([\d.,]+)$/iu.exec(raw);
    if (!match) fail(36,"không đúng định dạng.");
    const startMinute = clock(36,match[1]), endMinute = clock(36,match[2]);
    if (startMinute === endMinute || (endMinute < startMinute) !== (fold(match[3]) === "có") ||
        Math.round(number(36,match[4])*60) !== (endMinute-startMinute+1440)%1440)
      fail(36,"không khớp tổng giờ hoặc qua ngày.");
    return { startMinute,endMinute,workUnits:number(36,match[5]) };
  }) : starts.map((s,n)=>({startMinute:clock(2,s),endMinute:clock(3,ends[n]),workUnits:number(9,units[n])}));
  const startMinute=parts[0].startMinute,endMinute=parts[parts.length-1].endMinute;
  if (details.length) {
    if (startMinute !== clock(2) || endMinute !== clock(3)) fail(36,"không khớp giờ vào, giờ ra.");
    const sum = parts.reduce((total,p)=>total+p.workUnits,0);
    if (Math.abs(Math.round(sum*100)/100-number(9))>1e-8) fail(36,"không khớp tổng công.");
    const minutes = parts.reduce((total,p)=>total+(p.endMinute-p.startMinute+1440)%1440,0);
    if (cell(8) && Math.round(number(8)*60)!==minutes) fail(36,"không khớp tổng giờ của ca.");
  }
  if(cell(14)&&flag(14)!==(endMinute<startMinute))fail(14,"không khớp giờ vào và giờ ra.");
  const flexMode=choice(11,{"Không áp dụng":"none","Áp dụng cho giờ vào và giờ nghỉ của ca":"with_break","Chỉ áp dụng cho giờ vào của ca":"shift","Linh hoạt":"quota"} as const,"none");
  if((cell(12)||cell(13))&&(flexMode==="none"||flexMode==="quota"))fail(11,"chưa bật giờ vào linh hoạt.");
  const autoCheckoutPositionIds=named(26,refs.positions),autoCheckoutLevelIds=named(27,refs.levels);
  const checkout=!!(autoCheckoutPositionIds.length+autoCheckoutLevelIds.length);
  if(flag(22,checkout)!==checkout)fail(22,"cần khớp vị trí hoặc cấp bậc áp dụng.");
  const group=(kind:string,rows:Target[])=>rows.map(row=>({...row,id:"@"+kind+":"+row.id}));
  const basic=[...group("department",refs.departments),...group("position",refs.positions)];
  const automationTargets=named(32,[...basic,...group("jobTitle",refs.titles),...group("level",refs.levels)]);
  const filters=cell(24)==="Tất cả"?[]:named(24,[...basic,...group("jobTitle",refs.titles)]);
  const autoDetect=flag(23,!!cell(24));
  if(!autoDetect&&filters.length)fail(23,"chưa bật.");
  // The Trial export uses one line per interval with pipes between attributes.
  // A compact hand-written list may still use pipes between intervals.
  const overtimeLines = cell(35).includes("Qua ngày:") ? cell(35).split(/\r?\n/).filter(Boolean) : split(35);
  const overtimeSegments=overtimeLines.map(raw=>{
    const line = /^-\s*(\d\d?:\d\d)-(\d\d?:\d\d) \((Hôm nay|Hôm sau)\) \| Qua ngày: (Có|Không) \| Loại: (Tính công|Nghỉ bù) \| Tổng giờ: ([\d.,]+) \| Số công: ([\d.,]+)$/iu.exec(raw.trim());
    if (line) {
      const startMinute = clock(35,line[1]), endMinute = clock(35,line[2]);
      if ((endMinute < startMinute) !== (fold(line[4]) === "có") ||
          Math.round(number(35,line[6])*60) !== (endMinute-startMinute+1440)%1440)
        fail(35,"không khớp tổng giờ hoặc qua ngày.");
      return { startMinute,endMinute,nextDay:fold(line[3])==="hôm sau",
        mode:fold(line[5])==="nghỉ bù"?"leave":"work",workUnits:number(35,line[7]) };
    }
    const match=/^(\d\d?:\d\d)\s*[-–]\s*(\d\d?:\d\d)(?:\s+(Hôm sau))?(?:\s+(Nghỉ bù|Tính công))?$/i.exec(raw);
    if(!match)fail(35,"cần khoảng HH:MM-HH:MM.");
    return {startMinute:clock(35,match[1]),endMinute:clock(35,match[2]),nextDay:!!match[3],mode:fold(match[4]??"")==="nghỉ bù"?"leave":"work"};
  });
  const dto=plainToInstance(CreateShiftDto,{
    code:cell(0),name:cell(1),startMinute,endMinute,workUnits:multi?undefined:parts[0].workUnits,
    ...(multi?{segments:parts}:{}),breakStartMinute:optional(4),breakEndMinute:optional(5),
    punchWindowBeforeMinutes:optional(6),punchWindowAfterMinutes:optional(7),
    type:flexMode==="quota"?"flexible":"fixed",requiredMinutes:flexMode==="quota"?Math.round(number(8)*60):null,
    flexMode:flexMode==="quota"?"none":flexMode,flexAfterMinutes:optional(12)??0,flexBeforeMinutes:optional(13)??0,
    midShiftLateEarly:flag(15),midShiftOvertimeMode:choice(16,{"Không chấp nhận":"reject","Tự động tính":"auto","Tính theo đơn làm thêm":"request"} as const,"reject"),
    midShiftPunchRequired:flag(17),midShiftCheckinWindowMinutes:optional(18),midShiftCheckoutWindowMinutes:optional(19),
    autoOnHoliday:flag(20),autoAttendance:flag(21),autoDetect,autoCheckoutPositionIds,autoCheckoutLevelIds,
    applyDepartmentIds:filters.filter(v=>v.startsWith("@department:")).map(v=>v.split(":")[1]),
    applyJobTitleIds:filters.filter(v=>v.startsWith("@jobTitle:")).map(v=>v.split(":")[1]),
    applyPositionIds:filters.filter(v=>v.startsWith("@position:")).map(v=>v.split(":")[1]),
    description:cell(25)||null,overtimeOnShiftDate:cell(29) ? flag(29) : null,locationIds:[...named(30,refs.locations.filter(l=>l.type==="gps")),...named(31,refs.locations.filter(l=>l.type==="wifi" || l.type==="ip"))],
    automationTargets,timeChangeLeave:flag(33),flexAfterLeave:flag(34),...(overtimeSegments.length?{overtimeSegments}:{})
  });
  const problems=validateSync(dto);
  if(problems.length)throw new Error(problems.map(p=>Object.values(p.constraints??{}).join(" ")||p.property+" không hợp lệ.").join(" "));
  return {
    dto, active:flag(10,true), minutes:cell(8)?Math.round(number(8)*60):null,
    importBlankOvernight: !cell(14),
    importBlankMidOvertime: !cell(16),
  };
}
