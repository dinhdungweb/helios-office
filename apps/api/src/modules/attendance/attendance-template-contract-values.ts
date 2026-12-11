import type {TemplateValues} from "./attendance-template-formulas";
type ContractSource={code:string|null;type:string;contractTypeId:string|null;contractType:{name:string}|null;startDate:Date;endDate:Date|null;terminatedAt:Date|null;workMode:string|null;workplaceId:string|null;appendices:{effectiveFrom:Date;effectiveTo:Date|null;changes:unknown}[]};
export function templateContractValues(rows:ContractSource[],date:string,workplaces:ReadonlyMap<string,string>):TemplateValues{
 const iso=(value:Date)=>value.toISOString().slice(0,10);
 const row=rows.filter(row=>iso(row.startDate)<=date&&(!row.endDate||iso(row.endDate)>=date)&&(!row.terminatedAt||iso(row.terminatedAt)>=date)).sort((a,b)=>b.startDate.getTime()-a.startDate.getTime())[0];
 if(!row)return {CONTRACT_CODE:"",CONTRACT_TYPE_ID:"",CONTRACT_TYPE:"",CONTRACT_DATE_START:"",CONTRACT_DATE_FINISH:"",CONTRACT_WORK_TYPE:"",WORK_PLACE:""};
 let workplace=row.workplaceId,workMode=row.workMode;
 for(const appendix of [...row.appendices].sort((a,b)=>a.effectiveFrom.getTime()-b.effectiveFrom.getTime())){
  if(iso(appendix.effectiveFrom)>date||appendix.effectiveTo&&iso(appendix.effectiveTo)<date)continue;
  const changes=appendix.changes as {workMode?:string|null;workplaceId?:string|null}|null;
  if(changes&&"workMode" in changes)workMode=changes.workMode??null;
  if(changes&&"workplaceId" in changes)workplace=changes.workplaceId??null;
 }
 return {CONTRACT_CODE:row.code??"",CONTRACT_TYPE_ID:row.contractTypeId??row.type,CONTRACT_TYPE:row.contractType?.name??row.type,CONTRACT_DATE_START:iso(row.startDate),CONTRACT_DATE_FINISH:row.endDate?iso(row.endDate):"",CONTRACT_WORK_TYPE:workMode??"",WORK_PLACE:workplace?workplaces.get(workplace)??"":""};
}
