import {BadRequestException} from "@nestjs/common";
import type {Prisma} from "@prisma/client";
import type {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {settledAdvances} from "./attendance-settlements";
import {definitionKey,employeeCustomValueKey} from "./employee-field-keys";
import {normalizeEmployeeField,normalizeEmployeeFieldValue} from "./employee-field-values";

export const postingsName="Phát sinh chấm công theo ngày";
export const postingKeys=["CRM_MONEY","INCOME_MONEY","INCOME_BEFORE_VAT_MONEY","CRM_COMMISSION",
  "CRM_CONTRACT","CRM_PURCHASE","ADVANCE_PERIOD_MONEY","FINANCE_ADVANCE_MONEY","ADVANCE_CLEAR_MONEY"];
export type Posting={sourceId:string;date:string;metric:string;amount:number;status:"posted"|"void"};
const schema={sourceId:"char",date:"date",metric:"options",amount:"money",status:"options"} as const;
const fields=Object.keys(schema) as (keyof Posting)[];
const prior=new Map([["CRM_MONEY_LAST","CRM_MONEY"],["INCOME_MONEY_LAST","INCOME_MONEY"]]);
type Db=Pick<Prisma.TransactionClient,"employeeField">;

// The configured HR-35 table is also the UI for reviewing/importing entries.
// Decode by stable child IDs. Reject ambiguous shapes, never infer by order.
export function postingTable(definition:unknown){
  const def=normalizeEmployeeField(definition);
  const columns=new Map<string,string>();
  if(def.name!==postingsName||def.type!=="tableplus"||def.children.length!==fields.length)
    throw new BadRequestException("Sai cấu hình bảng phát sinh chấm công.");
  for(const key of fields){
    const column=def.children.find(c=>c.english?.name===key);
    if(!column?.id||column.type!==schema[key]||column.multiple||!column.required)
      throw new BadRequestException("Thiếu cột hoặc sai cấu hình phát sinh " + key);
    columns.set(key,column.id);
  }
  function decode(value:unknown):Posting[]{
    const rows=normalizeEmployeeFieldValue(def,value) as Record<string,string>[]|null;
    const seen=new Set<string>();
    return (rows??[]).map(row=>{
      const cell=(key:keyof Posting)=>row[columns.get(key)!];
      const sourceId=cell("sourceId"),metric=cell("metric"),amount=Number(cell("amount")),status=cell("status");
      if(!/^[\w.:-]{1,100}$/.test(sourceId)||!postingKeys.includes(metric)||!["posted","void"].includes(status)
        ||!Number.isSafeInteger(amount)||Math.abs(amount)>1e12||(["CRM_CONTRACT","CRM_PURCHASE"].includes(metric)&&amount<0))
        throw new BadRequestException("Dòng phát sinh chấm công không hợp lệ.");
      const id=sourceId+"/"+metric;
      if(seen.has(id))throw new BadRequestException("Trùng mã nguồn và chỉ tiêu trong bảng phát sinh.");
      seen.add(id);
      return {sourceId,date:cell("date"),metric,amount,status:status as Posting["status"]};
    });
  }
  function encode(entries:Posting[]){
    const raw=entries.map(entry=>Object.fromEntries(fields.map(key=>[columns.get(key)!,String(entry[key])])));
    decode(raw);
    return raw;
  }
  return {decode,encode};
}

export async function readPostings(db:Db,ids:string[],keys:ReadonlySet<string>,pii:PiiCipherService){
  const byEmployee=new Map<string,Posting[]>();
  const metrics=new Set([...keys].map(key=>prior.get(key)??key).filter(key=>postingKeys.includes(key)));
  if(metrics.has("ADVANCE_PERIOD_MONEY")||metrics.has("FINANCE_ADVANCE_MONEY")||metrics.has("ADVANCE_CLEAR_MONEY")){
    metrics.add("FINANCE_ADVANCE_MONEY");
    metrics.add("ADVANCE_CLEAR_MONEY");
  }
  if(!metrics.size||!ids.length)return byEmployee;
  const tables=await db.employeeField.findMany({
    where:{active:true,name:postingsName,type:"tableplus"},take:2,
    select:{id:true,definition:true,values:{where:{employeeId:{in:ids}},orderBy:{employeeId:"asc"},select:{employeeId:true,value:true}}}
  });
  if(tables.length>1)throw new BadRequestException("Có nhiều bảng "+postingsName);
  if(!tables.length)return byEmployee;
  const field=tables[0],table=postingTable(JSON.parse(pii.decrypt(field.definition,definitionKey)));
  for(const row of field.values){
    const decoded=JSON.parse(pii.decrypt(row.value,employeeCustomValueKey(row.employeeId,field.id)));
    byEmployee.set(row.employeeId,table.decode(decoded).filter(entry=>metrics.has(entry.metric)));
  }
  return byEmployee;
}

// Only roll forward a reconciled opening balance. A partial advance feed
// without an anchor must not overwrite the manual balance. A new opening
// supersedes all earlier openings and movements before its effective date.
function advanceOpening(entries:Posting[],from:string){
  const balances=entries.filter(p=>p.metric==="ADVANCE_PERIOD_MONEY"&&p.sourceId.startsWith("doc:opening:")
    && p.status==="posted"&&p.date<=from).sort((a,b)=>b.date.localeCompare(a.date));
  const anchor=balances[0];
  if(!anchor)return undefined;
  if(anchor.date===balances[1]?.date)
    throw new BadRequestException("Trùng số dư tạm ứng đầu ngày.");
  let total=anchor.amount;
  for(const p of entries){
    if(p.status!=="posted"||p.date<anchor.date||p.date>=from)continue;
    if(p.metric==="FINANCE_ADVANCE_MONEY")total+=p.amount;
    if(p.metric==="ADVANCE_CLEAR_MONEY")total-=p.amount;
  }
  if(Math.abs(total)>1e12)throw new BadRequestException("Số dư tạm ứng vượt giới hạn.");
  return total;
}

// A dated feed replaces the corresponding manual total only when it covers
// this employee, metric and period. Voiding the last entry explicitly yields
// zero. A missing feed leaves the existing monthly input untouched.
export function postingTotals(entries:Posting[]|undefined,keys:ReadonlySet<string>,month:string,from:string,to:string,
  segment?:{from:string;to:string}|null, options?:{receiptOnlyAdvances:boolean}){
  const result:Record<string,number>={};
  if(!entries?.length)return result;
  const {linkedAdvances,linkedReceipts}=settledAdvances(entries,to);
  const previous=new Date(month+"-01T00:00:00Z");
  previous.setUTCMonth(previous.getUTCMonth()-1);
  const last=previous.toISOString().slice(0,7);
  for(const key of keys){
    const base=prior.get(key);
    if(!base&&!postingKeys.includes(key))continue;
    if(key==="ADVANCE_PERIOD_MONEY"){
      const opening=advanceOpening(entries,from);
      if(opening!==undefined){
        result[key]=opening;
        continue;
      }
    }
    let total=0,found=false;
    for(const entry of entries){
      // Trial 580–582: with no account or manual amount, a disbursement
      // alone leaves this cell blank. A linked receipt activates zero in
      // its own period, even if the advance belongs to an earlier period.
      // Never suppress raw HR-35 metrics or change the reconciled ledger.
      if(key==="FINANCE_ADVANCE_MONEY"&&options?.receiptOnlyAdvances){
        if(entry.metric==="ADVANCE_CLEAR_MONEY"&&linkedReceipts.has(entry.sourceId)
          &&entry.date>=from&&entry.date<=to) found=true;
        if(entry.metric===key&&entry.sourceId.startsWith("doc:advance:"))continue;
      }
      // Trial 578/579: the period cell follows posted receipts, including
      // partial ones, on their own dates. The ledger still uses both sides.
      const linkedAdvance=entry.metric==="FINANCE_ADVANCE_MONEY" && linkedAdvances.has(entry.sourceId);
      const adjustment=key==="ADVANCE_PERIOD_MONEY" && entry.metric==="ADVANCE_CLEAR_MONEY"
        && linkedReceipts.has(entry.sourceId);
      if(!adjustment && entry.metric!==(base??key))continue;
      if(key==="ADVANCE_PERIOD_MONEY"&&entry.sourceId.startsWith("doc:opening:"))continue;
      if(base?!entry.date.startsWith(last+"-"):entry.date<from||entry.date>to)continue;
      found=true;
      // LAST is a reference to the previous calendar month on each row.
      if(entry.status==="void"||(!base&&segment&&(entry.date<segment.from||entry.date>segment.to)))continue;
      if(adjustment)total-=entry.amount;
      else if(!linkedAdvance)total+=entry.amount;
    }
    if(Math.abs(total)>1e12)throw new BadRequestException("Tổng phát sinh vượt giới hạn của "+key);
    if(found)result[key]=total;
  }
  return result;
}
