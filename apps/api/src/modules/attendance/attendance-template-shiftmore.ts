import type {Prisma} from "@prisma/client";
import type {TemplateValues} from "./attendance-template-formulas";

export const shiftMoreLabels={
  SHIFTMORE_ID:"Đơn tăng ca",SHIFTMORE_DETAIL_ID:"Chi tiết đơn tăng ca",
  TYPE_NB:"Tăng ca tính nghỉ bù hoặc tính công",IS_TIMECHANGE_LEAVE:"Phân ca tính phép theo giờ linh hoạt"
};
export const readsShiftMore=(refs:ReadonlySet<string>)=>
  ["SHIFTMORE_ID","SHIFTMORE_DETAIL_ID","TYPE_NB","IS_MAIN"].some(key=>refs.has("SHIFTS!"+key));

export async function shiftMoreInputs(db:Pick<Prisma.TransactionClient,"request">,ids:string[],from:string,to:string){
  if(!ids.length)return [];
  return db.request.findMany({
    where:{requesterId:{in:ids},type:"shift_extension",status:"approved",fromDate:{lte:new Date(to)},toDate:{gte:new Date(from)}},
    select:{id:true,code:true,requesterId:true,payload:true},orderBy:{id:"asc"}
  });
}

type Entry={date:string;shiftId:string;code:string;name:string};
type Window={date:string;start:number;end:number};
type Payload={entries:Entry[];windows:Window[];ranges?:{date:string;fromTime:string;toTime:string}[];compensatory?:unknown};
const clock=(minute:number)=>String(Math.floor(minute/60)%24).padStart(2,"0")+":"+String(minute%60).padStart(2,"0")+":00";

// Helios stores a UUID and a unique TC-YYYY-NNNNNN reference. Formula comparisons
// need numbers. Preserve numeric imports, otherwise use the year and sequence.
function numberOf(id:string,code:string){
  if(/^\d+$/.test(id)&&Number.isSafeInteger(Number(id)))return Number(id);
  const parts=code.match(/^TC-(\d{4})-(\d{6,})$/);
  return parts?Number(parts[1]+parts[2]):code;
}

export function shiftMoreRows(requests:Awaited<ReturnType<typeof shiftMoreInputs>>,from:string,to:string){
  const result=new Map<string,TemplateValues[]>();
  for(const request of requests){
    const data=request.payload as unknown as Payload|null;
    if(!Array.isArray(data?.entries)||!Array.isArray(data.windows))continue;
    const id=numberOf(request.id,request.code);
    let cursor=0;
    for(const [index,entry] of data.entries.entries()){
      // The request handler writes windows in entry order, with two windows
      // when the shift has a break. The selected shift can be edited later.
      const first=data.windows[cursor++];
      if(!first||first.date!==entry.date)break;
      const next=data.windows[cursor];
      // Ranges are sorted by time, entries by shift code. Match on start,
      // never by index when one employee has two shifts on the same date.
      const range=data.ranges?.find(r=>r.date===entry.date&&r.fromTime===clock(first.start).slice(0,5));
      const split=next?.date===entry.date&&(range?range.toTime!==clock(first.end).slice(0,5)
        :data.entries[index+1]?.date!==entry.date);
      const last=split?data.windows[cursor++]:first;
      if(entry.date<from||entry.date>to)continue;
      const minutes=first.end-first.start+(split?last.end-last.start:0);
      if(!Number.isFinite(minutes)||minutes<=0)continue;
      const key=request.requesterId+":"+entry.date;
      const detail=typeof id==="number"&&Number.isSafeInteger(id*100+index+1)?id*100+index+1:id+"-"+(index+1);
      const values:TemplateValues={SHIFTMORE_ID:id,SHIFTMORE_DETAIL_ID:detail,TYPE_NB:data.compensatory?1:0,
        IS_TIMECHANGE_LEAVE:0,IS_MAIN:0,SHIFT_ID:entry.shiftId,CODE:entry.code,NAME:entry.name,
        START:clock(first.start),END:clock(last.end),TOTAL_HOUR:minutes/60,IS_OVERDAY:Number(last.end>=1440),
        BREAK_START:split?clock(first.end):"",BREAK_END:split?clock(last.start):"",
        WORKHOUR_NB:data.compensatory?minutes/60:0};
      result.set(key,[...(result.get(key)??[]),values]);
    }
  }
  return result;
}
