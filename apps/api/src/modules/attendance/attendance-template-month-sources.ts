import type {Prisma} from "@prisma/client";
import type {TemplateValues} from "./attendance-template-formulas";

export const monthSourceLabels={
  STATE_ID:"ID khối nhân sự",STATE_CODE:"Mã khối nhân sự",STATE_NAME:"Tên khối nhân sự",
  WORK_PLACE_ALL:"Tổng số nhân sự cùng nơi làm việc",
  DEDUCT_PRIVATE:"Mức giảm trừ cá nhân",TAX_PERSON:"Mức miễn giảm thuế với 1 người phụ thuộc"
};

// Use the board month, including for periods which cross New Year.
// 954/2020/UBTVQH14 and 110/2025/UBTVQH15. TAX_PERSON is per dependent.
export function monthlyTaxRelief(month:string):TemplateValues{
  if(month>="2026-01")return {DEDUCT_PRIVATE:15500000,TAX_PERSON:6200000};
  if(month>="2020-01")return {DEDUCT_PRIVATE:11000000,TAX_PERSON:4400000};
  return {DEDUCT_PRIVATE:null,TAX_PERSON:null};
}

type LocationContract={employeeId:string;startDate:Date;endDate:Date|null;terminatedAt:Date|null;workplaceId:string|null;
  appendices:{effectiveFrom:Date;effectiveTo:Date|null;changes:unknown}[]};
export function workplaceOn(contract:LocationContract,date:string){
  const day=new Date(date);
  const amendment=contract.appendices.find(a=>a.effectiveFrom<=day&&(!a.effectiveTo||a.effectiveTo>=day)
    &&a.changes&&typeof a.changes==="object"&&"workplaceId" in a.changes);
  return amendment?(amendment.changes as {workplaceId:string|null}).workplaceId:contract.workplaceId;
}

// Use the same order as the board. Each person counts once, even with overlapping contracts or a split row.
export function workplaceHeadcounts(contracts:LocationContract[]){
  const cache=new Map<string,Map<string,number>>();
  return (employeeId:string,date:string)=>{
    if(!cache.has(date)){
      const day=new Date(date),places=new Map<string,string|null>(),counts=new Map<string,number>();
      for(const row of contracts){
        if(places.has(row.employeeId)||row.startDate>day||row.endDate&&row.endDate<day||row.terminatedAt&&row.terminatedAt<day)continue;
        const place=workplaceOn(row,date);
        places.set(row.employeeId,place);
        if(place)counts.set(place,(counts.get(place)??0)+1);
      }
      const values=new Map<string,number>();
      for(const [id,place] of places)if(place)values.set(id,counts.get(place)??0);
      cache.set(date,values);
    }
    return cache.get(date)?.get(employeeId)??0;
  };
}

export async function workplaceInputs(db:Pick<Prisma.TransactionClient,"contract">,ids:string[],from:string,to:string){
  if(!ids.length)return [];
  const rows=await db.contract.findMany({
    where:{employeeId:{in:ids},status:{in:["active","superseded","terminated"]},startDate:{lte:new Date(to)},
      AND:[{OR:[{endDate:null},{endDate:{gte:new Date(from)}}]},{OR:[{terminatedAt:null},{terminatedAt:{gte:new Date(from)}}]}]},
    select:{employeeId:true,startDate:true,endDate:true,terminatedAt:true,workplaceId:true,
      appendices:{where:{effectiveFrom:{lte:new Date(to)}},select:{effectiveFrom:true,effectiveTo:true,changes:true},orderBy:[{effectiveFrom:"desc"},{id:"asc"}]}},
    orderBy:[{startDate:"desc"},{id:"asc"}]
  });
  return rows.map(row=>({...row,appendices:row.appendices.filter(a=>a.changes&&typeof a.changes==="object"&&"workplaceId" in a.changes)
    .map(a=>({...a,changes:{workplaceId:(a.changes as {workplaceId:string|null}).workplaceId}}))}));
}
