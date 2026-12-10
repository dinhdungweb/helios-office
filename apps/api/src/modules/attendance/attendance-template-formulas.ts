import {BadRequestException} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {compilePayrollExpression, payrollNumeric, type PayrollScalar} from "../payroll/payroll-expression";
import type {MealSource} from "./attendance-meal-formula";

export const TEMPLATE_FORMULA_SCOPES=["SHIFTS","DATES","OVERTIMES","MEETINGS","MISSIONS","CHECKINOUTS","MONTH"] as const;
export type TemplateFormulaScope=typeof TEMPLATE_FORMULA_SCOPES[number];
export type TemplateFormulaRow={scope:TemplateFormulaScope;kind:"formula"|"column"|"constant";key:string;label:string;expression:string;result:"number"|"text";personal:boolean;company:boolean;description:string;displayLabel?:string};
type Values=Record<string,number|string|null>;
export const EXTRA_TEMPLATE_SCOPES=["MEETINGS","MISSIONS","CHECKINOUTS"] as const;
export type ExtraTemplateScope=typeof EXTRA_TEMPLATE_SCOPES[number];
export type TemplateExtraRows=Partial<Record<ExtraTemplateScope,Values[]>>;
const isExtraScope=(scope:TemplateFormulaScope):scope is ExtraTemplateScope=>(EXTRA_TEMPLATE_SCOPES as readonly string[]).includes(scope);
type SourceDay=MealSource&{overtimeMinutes:number;flags:string[];policySnapshot:unknown};
export const TEMPLATE_SOURCE_KEYWORDS=[
  {key:"WORKDAY",label:"Công làm việc của ca/ngày",scopes:["SHIFTS","DATES"]},
  {key:"WORKHOUR",label:"Giờ làm việc của ca/ngày",scopes:["SHIFTS","DATES"]},
  {key:"WORKMINUTE",label:"Phút làm việc của ca/ngày",scopes:["SHIFTS","DATES"]},
  {key:"LATE_MINUTE",label:"Phút đi muộn",scopes:["SHIFTS","DATES"]},
  {key:"SOON_MINUTE",label:"Phút về sớm",scopes:["SHIFTS","DATES"]},
  {key:"OUTSIDE_MINUTE",label:"Phút ra ngoài trong ca (từ chốt Ra đến chốt Vào tiếp theo)",scopes:["SHIFTS","DATES"]},
  {key:"PAID_LEAVE_UNITS",label:"Công nghỉ hưởng lương",scopes:["SHIFTS","DATES"]},
  {key:"STATUS",label:"Trạng thái kết quả tính công",scopes:["SHIFTS","DATES"]},
  {key:"OVERTIME_MINUTES",label:"Phút làm thêm đã duyệt trong ngày",scopes:["OVERTIMES","DATES"]},
  {key:"ROW_COUNT",label:"Một bản ghi nguồn (tổng hợp bằng SUM)",scopes:["MEETINGS","MISSIONS","CHECKINOUTS"]},
  {key:"DATE",label:"Ngày bản ghi nguồn",scopes:["MEETINGS","MISSIONS","CHECKINOUTS"]},
  {key:"START",label:"Giờ bắt đầu khoảng vắng mặt đã duyệt",scopes:["MEETINGS"]},
  {key:"END",label:"Giờ kết thúc khoảng vắng mặt đã duyệt",scopes:["MEETINGS"]},
  {key:"APPROVED_MINUTE",label:"Phút vắng mặt đăng ký đã duyệt",scopes:["MEETINGS"]},
  {key:"APPROVED_HOUR",label:"Giờ vắng mặt đăng ký đã duyệt",scopes:["MEETINGS"]},
  {key:"HAS_SALARY",label:"Việc công ty được tính giờ làm (1/0)",scopes:["MEETINGS"]},
  {key:"MISSION_ID",label:"Mã đơn công tác đã duyệt",scopes:["MISSIONS"]},
  {key:"TIME_START",label:"Giờ bắt đầu ghi trên đơn công tác",scopes:["MISSIONS"]},
  {key:"TIME_END",label:"Giờ kết thúc ghi trên đơn công tác",scopes:["MISSIONS"]},
  {key:"DATE_START",label:"Ngày bắt đầu khoảng công tác",scopes:["MISSIONS"]},
  {key:"DATE_END",label:"Ngày kết thúc khoảng công tác",scopes:["MISSIONS"]},
  {key:"TIME",label:"Giờ chốt công theo múi giờ công ty",scopes:["CHECKINOUTS"]},
  {key:"TYPE",label:"Nguồn ghi nhận log (machine/web/app/explanation)",scopes:["CHECKINOUTS"]},
  {key:"DIRECTION",label:"Hướng vào/ra nếu log có khai báo",scopes:["CHECKINOUTS"]},
  {key:"MACHINE_CODE",label:"Mã thiết bị của log máy",scopes:["CHECKINOUTS"]},
  {key:"STANDARD_WORKDAY",label:"Công chuẩn theo nhóm của mẫu",scopes:["MONTH"]},
  {key:"TOTAL_DAY",label:"Số ngày trong chu kỳ bảng công",scopes:["MONTH"]},
  {key:"TOTAL_SUNDAY",label:"Số Chủ nhật trong chu kỳ",scopes:["MONTH"]},
  {key:"TOTAL_SATURDAY",label:"Số thứ Bảy trong chu kỳ",scopes:["MONTH"]},
] as const;
const aliases=["WORKED_MINUTES","WORK_UNITS","LATE_MINUTES","EARLY_MINUTES"];
const outputs=["CAL_WORKDAY","CAL_WORKHOUR","CAL_WORKMINUTE","CAL_MEALDAY"];
const sourceKeys=(scope:TemplateFormulaScope)=>[...TEMPLATE_SOURCE_KEYWORDS.filter(x=>(x.scopes as readonly string[]).includes(scope)).map(x=>x.key),...(scope==="SHIFTS"||scope==="DATES"?aliases:[]),...(isExtraScope(scope)?[]:outputs)];
type Compiled=TemplateFormulaRow&{compiled:ReturnType<typeof compilePayrollExpression>;ranges:{token:string;fn:string;scope:TemplateFormulaScope;key:string}[]};

// Compile each expression once. Cross-table references are restricted to reductions;
// arbitrary identifiers, JavaScript and spreadsheet external links never execute.
export function compileTemplateFormulas(input:unknown):Compiled[]{
  if(input==null)return [];
  if(!Array.isArray(input)||input.length>100)throw new BadRequestException("Tối đa 100 dòng công thức.");
  const rows=input as TemplateFormulaRow[];
  const ids=new Set<string>();
  for(const row of rows){
    if(!row||!TEMPLATE_FORMULA_SCOPES.includes(row.scope)||!["formula","column","constant"].includes(row.kind)||!/^([A-Z][A-Z0-9_]{0,39})$/.test(row.key)||typeof row.label!=="string"||!row.label.trim()||row.label.length>200||typeof row.expression!=="string"||row.expression.length>500||!["number","text"].includes(row.result)||typeof row.personal!=="boolean"||typeof row.company!=="boolean"||typeof row.description!=="string"||row.description.length>1000)throw new BadRequestException("Dòng công thức không hợp lệ.");
    const id=row.scope+"!"+row.key;
    if(row.displayLabel!==undefined&&(typeof row.displayLabel!=="string"||row.displayLabel.length>200))throw new BadRequestException("Tên hiển thị tối đa 200 ký tự.");
    if(ids.has(id))throw new BadRequestException(`Trùng từ khóa ${id}.`);
    ids.add(id);
    if(row.kind==="formula"&&(isExtraScope(row.scope)||!outputs.includes(row.key)||row.result!=="number"))throw new BadRequestException("Chọn đại lượng tính công dạng số có sẵn.");
    if(row.kind==="formula"&&((row.key==="CAL_MEALDAY"&&!["SHIFTS","OVERTIMES"].includes(row.scope))||(row.scope==="OVERTIMES"&&row.key!=="CAL_MEALDAY")))throw new BadRequestException("Công ăn được tính tại Ca hoặc Làm thêm; tổng hợp bằng tổng hai phần.");
    if(row.key.startsWith("RANGE_")||(row.kind!=="formula"&&(sourceKeys(row.scope).includes(row.key)||outputs.includes(row.key))))throw new BadRequestException(`Từ khóa ${row.key} đã được hệ thống sử dụng.`);
  }
  const compiled=rows.map(row=>{
    const ranges:Compiled["ranges"]=[];
    // A quoted string is kept intact, even if it happens to contain SUM(...).
    const expression=row.expression.replace(/"(?:[^"]|"")*"|\b(SUM|MIN|MAX|COUNT)\(\s*(SHIFTS|DATES|OVERTIMES|MEETINGS|MISSIONS|CHECKINOUTS)!([A-Z][A-Z0-9_]*)\s*\)/gi,(match,fn:string,scope:string,key:string)=>{
      if(!fn)return match;
      const token=`RANGE_${ranges.length}`;
      ranges.push({token,fn:fn.toUpperCase(),scope:scope.toUpperCase() as TemplateFormulaScope,key:key.toUpperCase()});return token;
    });
    try{
      const parsed=compilePayrollExpression(expression);
      for(const ref of parsed.references)if(!sourceKeys(row.scope).includes(ref)&&!ids.has(row.scope+"!"+ref)&&!ranges.some(r=>r.token===ref))throw new Error(`Từ khóa ${ref} không thuộc ${row.scope}.`);
      for(const range of ranges){
        if(row.scope!=="MONTH"&&!(row.scope==="DATES"&&["SHIFTS","OVERTIMES","MEETINGS","MISSIONS","CHECKINOUTS"].includes(range.scope)))throw new Error("Tham chiếu bảng chỉ dùng từ ngày tới ca/làm thêm hoặc từ tháng tới ngày/ca/làm thêm.");
        if(!sourceKeys(range.scope).includes(range.key)&&!ids.has(range.scope+"!"+range.key))throw new Error(`Không có từ khóa ${range.scope}!${range.key}.`);
      }
      return {...row,compiled:parsed,ranges};
    }catch(error){throw new BadRequestException(`${row.scope}!${row.key}: ${error instanceof Error?error.message:"Công thức không hợp lệ."}`);}
  });
  // Resolve same-table dependencies regardless of row order, reject cycles on save.
  const sorted:Compiled[]=[],visiting=new Set<string>(),done=new Set<string>();
  function visit(row:Compiled){
    const id=row.scope+"!"+row.key;if(done.has(id))return;
    if(visiting.has(id))throw new BadRequestException(`Công thức phụ thuộc vòng tại ${id}.`);
    visiting.add(id);
    for(const ref of row.compiled.references){const dep=compiled.find(x=>x.scope===row.scope&&x.key===ref);if(dep)visit(dep);}
    visiting.delete(id);done.add(id);sorted.push(row);
  }
  compiled.forEach(visit);return sorted;
}
function sourceValues(day:MealSource&{outsideMinutes?:number}):Values{
  return {OUTSIDE_MINUTE:day.outsideMinutes??0,WORKDAY:day.workUnits,WORKHOUR:day.workedMinutes/60,WORKMINUTE:day.workedMinutes,PAID_LEAVE_UNITS:day.paidLeaveUnits,LATE_MINUTE:day.lateMinutes,SOON_MINUTE:day.earlyMinutes,STATUS:day.status,WORKED_MINUTES:day.workedMinutes,WORK_UNITS:day.workUnits,LATE_MINUTES:day.lateMinutes,EARLY_MINUTES:day.earlyMinutes,CAL_WORKDAY:day.workUnits,CAL_WORKHOUR:day.workedMinutes/60,CAL_WORKMINUTE:day.workedMinutes,CAL_MEALDAY:0};
}
function runRows(scope:TemplateFormulaScope,values:Values,rows:Compiled[],tables:Partial<Record<TemplateFormulaScope,Values[]>>,issues:string[]):Values{
  for(const row of rows.filter(row=>row.scope===scope)){
    try{
      const inputs=new Map<string,PayrollScalar>();
      for(const ref of row.compiled.references){
        const range=row.ranges.find(r=>r.token===ref);
        if(range){
          const raw=(tables[range.scope]??[]).map(v=>v[range.key]);
          if(raw.some(v=>v==null||typeof v!=="number"))throw new Error("Thiếu dữ liệu hoặc đại lượng tổng hợp không phải số.");
          const numbers=raw as number[];
          const result=range.fn==="COUNT"?numbers.length:range.fn==="SUM"?numbers.reduce((a,b)=>a+b,0):numbers.length?(range.fn==="MIN"?Math.min(...numbers):Math.max(...numbers)):0;
          inputs.set(ref,new Prisma.Decimal(result));
        }else{
          const value=values[ref];if(value==null)throw new Error(`Thiếu dữ liệu ${ref}.`);
          inputs.set(ref,typeof value==="number"?new Prisma.Decimal(value):value);
        }
      }
      const evaluated=row.compiled.evaluate(inputs);
      if(row.result==="number"){
        const value=payrollNumeric(evaluated).toNumber();if(!Number.isFinite(value)||Math.abs(value)>1e12||(row.key==="CAL_MEALDAY"&&(value<0||value>1000)))throw new Error("Kết quả ngoài giới hạn.");
        values[row.key]=Math.round(value*1e6)/1e6;
      }else values[row.key]=typeof evaluated==="string"?evaluated:evaluated.toString();
    }catch(error){values[row.key]=null;issues.push(`${scope}!${row.key}: ${error instanceof Error?error.message:"Lỗi tính công thức."}`);}
  }
  return values;
}
export function evaluateTemplateFormulas(rows:Compiled[],cells:{date:string;source:SourceDay|null}[],dates:string[],legacy?:{shift:(input:Record<string,number|string>)=>number;overtime:(input:Record<string,number|string>)=>number},monthInputs:Values={},extras:ReadonlyMap<string,TemplateExtraRows>=new Map()){
  const allShifts:Values[]=[],allDates:Values[]=[],allOvertimes:Values[]=[],issues:string[]=[];
  const extraTotals:Record<ExtraTemplateScope,Values[]>={MEETINGS:[],MISSIONS:[],CHECKINOUTS:[]};
  const dayResults=cells.map(cell=>{
    const extraToday:TemplateExtraRows={};
    for(const scope of EXTRA_TEMPLATE_SCOPES){
      const records=(extras.get(cell.date)?.[scope]??[]).map(values=>runRows(scope,{...values},rows,{},issues));
      extraToday[scope]=records;extraTotals[scope].push(...records);
    }
    if(!cell.source)return {date:cell.date,values:null};
    const day=cell.source,snapshot=day.policySnapshot as {shiftParts?:MealSource[];shiftCode?:string}|null;
    const ambiguous=day.flags.includes("multiple_shifts")||snapshot?.shiftCode?.includes(" + ");
    const sources=day.shiftId?day.flags.includes("manual")&&(snapshot?.shiftParts?.length??0)>1?null:(snapshot?.shiftParts?.length?snapshot.shiftParts:ambiguous?null:[day]):[];
    const legacyMeal=(scope:"shift"|"overtime",values:Values)=>{try{return legacy?.[scope](values as Record<string,number|string>)??0;}catch{return null;}};
    const shiftRows=sources?.map(part=>{const values=sourceValues(part);values.CAL_MEALDAY=legacyMeal("shift",values);return runRows("SHIFTS",values,rows,{},issues);})??[Object.fromEntries(sourceKeys("SHIFTS").map(key=>[key,null]))];
    if(sources===null)issues.push(`${cell.date}: Chưa có dữ liệu riêng từng ca; cần tính lại kỳ mở.`);
    const overtimeRows=day.overtimeMinutes>0?[runRows("OVERTIMES",{OVERTIME_MINUTES:day.overtimeMinutes,CAL_WORKHOUR:day.overtimeMinutes/60,CAL_WORKMINUTE:day.overtimeMinutes,CAL_WORKDAY:0,CAL_MEALDAY:legacyMeal("overtime",{OVERTIME_MINUTES:day.overtimeMinutes})},rows,{},issues)]:[];
    const daily=sourceValues(day);daily.OVERTIME_MINUTES=day.overtimeMinutes;
    // AT-51: the day's time out is the sum over its shifts.
    daily.OUTSIDE_MINUTE=shiftRows.some(value=>value.OUTSIDE_MINUTE==null)?null:shiftRows.reduce((sum,value)=>sum+Number(value.OUTSIDE_MINUTE??0),0);
    for(const key of outputs){
      const values=shiftRows.map(value=>value[key]);
      daily[key]=values.some(v=>v==null)?null:values.reduce<number>((sum,value)=>sum+Number(value??0),0);
    }
    daily.CAL_MEALDAY=daily.CAL_MEALDAY==null||overtimeRows.some(v=>v.CAL_MEALDAY==null)?null:Number(daily.CAL_MEALDAY)+overtimeRows.reduce((sum,v)=>sum+Number(v.CAL_MEALDAY??0),0);
    const result=runRows("DATES",daily,rows,{SHIFTS:shiftRows,OVERTIMES:overtimeRows,...extraToday},issues);
    allShifts.push(...shiftRows);allOvertimes.push(...overtimeRows);allDates.push(result);
    const visibleValues:Values={};
    for(const row of rows.filter(row=>row.scope!=="MONTH")){
      const table=row.scope==="SHIFTS"?shiftRows:row.scope==="OVERTIMES"?overtimeRows:isExtraScope(row.scope)?extraToday[row.scope]??[]:[result];
      const values=table.map(value=>value[row.key]);
      visibleValues[row.scope+"!"+row.key]=values.some(value=>value==null)?null:values.length===1?values[0]:values.join(" | ");
    }
    const mealSum=(table:Values[])=>table.some(value=>value.CAL_MEALDAY==null)?null:table.reduce((sum,value)=>sum+Number(value.CAL_MEALDAY??0),0);
    return {date:cell.date,values:result,columns:visibleValues,meal:{shift:mealSum(shiftRows),overtime:mealSum(overtimeRows),total:result.CAL_MEALDAY as number|null}};
  });
  const month:Values={...monthInputs,TOTAL_DAY:dates.length,TOTAL_SUNDAY:dates.filter(d=>new Date(d).getUTCDay()===0).length,TOTAL_SATURDAY:dates.filter(d=>new Date(d).getUTCDay()===6).length};
  for(const key of outputs){const values=allDates.map(value=>value[key]);month[key]=values.some(v=>v==null)?null:values.reduce<number>((sum,value)=>sum+Number(value??0),0);}
  runRows("MONTH",month,rows,{SHIFTS:allShifts,DATES:allDates,OVERTIMES:allOvertimes,...extraTotals},issues);
  return {days:dayResults,month,issues:[...new Set(issues)]};
}
