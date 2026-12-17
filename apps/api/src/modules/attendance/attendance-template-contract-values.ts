import {workFormAppendix} from "./attendance-template-segments";
import type {TemplateValues} from "./attendance-template-formulas";
type ContractSource={code:string|null;type:string;contractTypeId:string|null;contractType:{name:string;durationMonths?:number|null;isProbation?:boolean}|null;signedDate?:Date|null;workingHours?:string|null;startDate:Date;endDate:Date|null;terminatedAt:Date|null;workMode:string|null;workplaceId:string|null;appendices:{code?:string;effectiveFrom:Date;effectiveTo:Date|null;changes:unknown}[]};
export function templateContractValues(rows:ContractSource[],date:string,workplaces:ReadonlyMap<string,string>,splitFrom?:string):TemplateValues{
 const iso=(value:Date)=>value.toISOString().slice(0,10);
 const row=rows.filter(row=>iso(row.startDate)<=date&&(!row.endDate||iso(row.endDate)>=date)&&(!row.terminatedAt||iso(row.terminatedAt)>=date)).sort((a,b)=>b.startDate.getTime()-a.startDate.getTime())[0];
 if(!row)return {CONTRACT_TITLE:"",CONTRACT_DURATION:"",CONTRACT_HOUR:"",RELDATE_JOIN:"",CONTRACT_CODE:"",CONTRACT_TYPE_ID:"",CONTRACT_TYPE:"",CONTRACT_DATE_START:"",CONTRACT_DATE_FINISH:"",CONTRACT_WORK_TYPE:"",WORK_PLACE:"",WORK_PLACE_ID:""};
 let workplace=row.workplaceId,workMode=row.workMode,hours=row.workingHours;
 for(const appendix of [...row.appendices].sort((a,b)=>a.effectiveFrom.getTime()-b.effectiveFrom.getTime())){
  if(iso(appendix.effectiveFrom)>date||appendix.effectiveTo&&iso(appendix.effectiveTo)<date)continue;
  const changes=appendix.changes as {workingHours?:string|null;workMode?:string|null;workplaceId?:string|null}|null;
  if(changes&&"workingHours" in changes)hours=changes.workingHours;
  if(changes&&"workMode" in changes)workMode=changes.workMode??null;
  if(changes&&"workplaceId" in changes)workplace=changes.workplaceId??null;
 }
 const source=splitFrom?workFormAppendix(row.appendices,date,splitFrom):undefined;
 if(source)workMode=(source.changes as {workMode?:string|null}).workMode??null;
 const modes=new Map([["fulltime","Toàn thời gian"],["parttime","Bán thời gian"],["remote","Làm việc từ xa"],["hybrid","Kết hợp"]]);
 const months=row.contractType?.durationMonths;
 const duration=months===undefined?"":months===null?"Vô thời hạn":months%12===0?months/12+" năm":months+" tháng";
 return {CONTRACT_TITLE:row.contractType?.name??"",CONTRACT_DURATION:duration,CONTRACT_HOUR:hours??"",
   RELDATE_JOIN:row.contractType?.isProbation===false?iso(row.signedDate??row.startDate):"",CONTRACT_CODE:source?.code??row.code??"",CONTRACT_TYPE_ID:row.contractTypeId??row.type,CONTRACT_TYPE:row.contractType?.name??row.type,CONTRACT_DATE_START:iso(source?.effectiveFrom??row.startDate),CONTRACT_DATE_FINISH:source?(source.effectiveTo?iso(source.effectiveTo):""):row.endDate?iso(row.endDate):"",CONTRACT_WORK_TYPE:modes.get(workMode??"")??workMode??"",WORK_PLACE:workplace?workplaces.get(workplace)??"":"",WORK_PLACE_ID:workplace??""};
}
