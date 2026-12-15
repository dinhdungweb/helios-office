import type {StoredPlan,PlanConfig} from "../shifts/assignment-plan";
import type {SplitChange} from "./attendance-timesheet.service";

export const TEMPLATE_SPLIT_MODES=["standard","organization","position_salary","allowance","contract","job_standard","work_form","level"] as const;
// shift_type is available only in the company policy, not the template picker.
export type TemplateSplitMode=typeof TEMPLATE_SPLIT_MODES[number] | "shift_type";
type Ref={id:string;name:string}|null;
export type TemplateEmploymentState={standardWorkdays?:number|null;workMode?:string;department:{id:string;name:string};position:Ref;jobTitle:Ref};
export type TemplateSplitFacts={standard:string;salary:string;allowance:string;contract:string;workForm:string;level:string;shift_type?:string};
export type TemplateSegment=TemplateEmploymentState&{from:string;to:string};

// Trial 566: an empty selector inherits the company policy. An explicit
// "none" disables it. The policy calls the allowance option "salary".
export function templateSplitModes(value:{splitModes?:unknown;splitMode?:string},policy:readonly string[]=[]):TemplateSplitMode[]{
  const explicit=Array.isArray(value.splitModes)&&value.splitModes.length>0;
  const inherited=!explicit&&value.splitMode==="default";
  const values=explicit?value.splitModes as unknown[]:
    value.splitMode==="default"?policy.map(item=>item==="department_position"?"organization":item==="salary"?"allowance":item):[value.splitMode];
  return [...new Set(values.filter((mode):mode is TemplateSplitMode=>(inherited&&mode==="shift_type")||(TEMPLATE_SPLIT_MODES as readonly unknown[]).includes(mode)))];
}

// Rewind future changes as well as changes within the requested cycle. Current
// employee labels must not be projected back into an older reporting period.
export function templateEmploymentDays(dates:string[],current:TemplateEmploymentState,changes:SplitChange[]){
  const ordered=[...changes].sort((a,b)=>a.date.localeCompare(b.date));
  const state={...current};
  const apply=(terms:SplitChange["before"])=>{
    if(!terms)return;
    if(terms.department&&typeof terms.department==="object")state.department=terms.department as NonNullable<Ref>;
    if("standardWorkdays" in terms)state.standardWorkdays=typeof terms.standardWorkdays==="number"?terms.standardWorkdays:null;
    if("workMode" in terms)state.workMode=typeof terms.workMode==="string"?terms.workMode:"";
    if("position" in terms)state.position=(terms.position as Ref)??null;
    if("jobTitle" in terms)state.jobTitle=(terms.jobTitle as Ref)??null;
  };
  for(const change of [...ordered].reverse())if(change.date>dates[0])apply(change.before);
  const result=new Map<string,TemplateEmploymentState>();
  for(const date of dates){
    for(const change of ordered)if(change.date===date&&date>dates[0])apply(change.after);
    result.set(date,{...state});
  }
  return result;
}

// Keep days without an assigned shift in the surrounding segment. A
// weekend, a repeated shift type or a different order of identical types
// must not create an extra row.
export function shiftTypeTimeline(dates:string[],typesFor:(date:string)=>readonly string[]){
  const types=new Map<string,string>();
  let previous="";
  for(const date of dates){
    const current=[...new Set(typesFor(date))].sort().join("+");
    if(current)previous=current;
    types.set(date,previous);
  }
  // Trial 553: a one-day substitution between two consecutive days of the
  // same category left a single row. Keep actual daily SHIFT_TYPE unchanged.
  const original=new Map(types);
  for(let i=1;i<dates.length-1;i++){
    const before=original.get(dates[i-1]),after=original.get(dates[i+1]);
    if(before&&before===after&&before!==original.get(dates[i])&&typesFor(dates[i-1]).length&&typesFor(dates[i+1]).length)
      types.set(dates[i],before);
  }
  const first=dates.find(date=>types.get(date));
  if(first)for(const date of dates){
    if(types.get(date))break;
    types.set(date,types.get(first)!);
  }
  return types;
}

export function templateSegments(dates:string[],states:Map<string,TemplateEmploymentState>,modes:TemplateSplitMode[],facts:(date:string,state:TemplateEmploymentState)=>TemplateSplitFacts):TemplateSegment[]{
  if(!modes.length||!dates.length)return [];
  const result:TemplateSegment[]=[];
  let signature:string|undefined;
  for(const date of dates){
    const state=states.get(date)!;
    const value=facts(date,state);
    const next=JSON.stringify(modes.map(mode=>mode==="organization"?[state.department.id,state.position?.id??null]:mode==="job_standard"?[state.jobTitle?.id??null,value.standard]:mode==="position_salary"?value.salary:mode==="work_form"?value.workForm:value[mode]));
    if(next!==signature){result.push({department:state.department,position:state.position,jobTitle:state.jobTitle,from:date,to:date});signature=next;}
    else result[result.length-1].to=date;
  }
  return result.length>1?result:[];
}

export type TemplateSalaryPeriod={insuranceSalary?:string|null;effectiveFrom:Date;effectiveTo:Date|null;lines:{amount:string;component:{id:string;kind:string;code?:string;taxable?:boolean}}[]};
// Plain amounts exist only while comparing periods, never in report DTOs or logs.
export function templateSalaryFacts(rows:TemplateSalaryPeriod[],decrypt:(value:string)=>string){
  const periods=rows.map(row=>({from:row.effectiveFrom.toISOString().slice(0,10),to:row.effectiveTo?.toISOString().slice(0,10)??null,
    // Trial 564 starts a new segment when P1 changes even at equal gross.
    // Compare salary components by identity and amount, independently of allowances.
    salary:JSON.stringify(row.lines.filter(line=>line.component.kind==="salary").map(line=>[line.component.id,decrypt(line.amount)]).sort()),
    allowance:JSON.stringify(row.lines.filter(line=>line.component.kind==="allowance").map(line=>[line.component.id,decrypt(line.amount)]).sort())
  })).filter(row=>!row.to||row.to>=row.from).sort((a,b)=>b.from.localeCompare(a.from));
  return (date:string)=>periods.find(row=>row.from<=date&&(!row.to||date<=row.to))??{salary:"[]",allowance:"[]"};
}

export type TemplateContractPeriod={id:string;type?:string;contractTypeId?:string|null;startDate:Date;endDate:Date|null;terminatedAt:Date|null;workMode:string|null;appendices:{effectiveFrom:Date;effectiveTo:Date|null;changes:unknown}[]};
// Trial 583 splits at the start of a work-form change. The appendix's end
// date stays visible in the export, but does not itself start another row.
// For an ordinary as-of lookup use the requested date as the lower bound.
export function workFormAppendix<T extends TemplateContractPeriod["appendices"][number]>(rows:T[],date:string,periodFrom=date){
  return rows.filter(row=>row.effectiveFrom.toISOString().slice(0,10)<=date
    &&(!row.effectiveTo||row.effectiveTo.toISOString().slice(0,10)>=periodFrom)
    &&row.changes&&typeof row.changes==="object"&&"workMode" in row.changes)
    .sort((a,b)=>b.effectiveFrom.getTime()-a.effectiveFrom.getTime())[0];
}

export function templateContractFacts(rows:TemplateContractPeriod[],date:string,fallback="",periodFrom=date){
  const day=(value:Date)=>value.toISOString().slice(0,10);
  const row=rows.filter(row=>day(row.startDate)<=date&&(!row.endDate||day(row.endDate)>=date)&&(!row.terminatedAt||day(row.terminatedAt)>=date)).sort((a,b)=>day(b.startDate).localeCompare(day(a.startDate)))[0];
  if(!row)return {contract:"",workForm:fallback};
  const appendix=workFormAppendix(row.appendices,date,periodFrom);
  const workForm=appendix?(appendix.changes as {workMode?:string|null}).workMode:row.workMode;
  return {contract:row.contractTypeId??row.type??row.id,workForm:workForm||fallback};
}

// The assigned category belongs to the winning plan, not the clock rules
// (fixed/flexible) of each underlying shift. An unplanned default is regular.
export function assignmentFacts(plans:StoredPlan[]){
  const configs=new Map(plans.map(p=>[p.id,p.config as PlanConfig]));
  return (planId:string|undefined,scheduled:boolean)=>{
    const config=planId?configs.get(planId):undefined;
    const category=scheduled?(config?.category==="rotating"?"Ca kíp":"Hành chính"):"";
    return {SHIFT_TYPE:category,IS_SHIFT_TRANSFER:Number(scheduled&&config?.kind==="mobile")};
  };
}
