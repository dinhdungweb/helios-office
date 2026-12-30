import {BadRequestException} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {compilePayrollExpression,payrollNumeric} from "../payroll/payroll-expression";
import {datesBetween} from "../shifts/shift-resolver";
import {templateCalendarTotals} from "./attendance-template-calendar";
import {templateConstantIsLiteral,templateConstantIsNumber} from "./attendance-template-constant";
export const TEMPLATE_STANDARD_MODES=["cycle_sunday","cycle_weekend","cycle_half_saturday","cycle_sunday_adjustment","scheduled_shifts","cycle_rest_days","start_sunday","start_weekend","end_sunday","end_weekend","custom"] as const;
export type TemplateStandardRule={mode:typeof TEMPLATE_STANDARD_MODES[number];expression:string;departmentIds:string[];positionIds:string[]};
const keys=["TOTAL_DAY","TOTAL_SUNDAY","TOTAL_MONDAY","TOTAL_TUESDAY","TOTAL_WEDNESDAY","TOTAL_THURSDAY","TOTAL_FRIDAY","TOTAL_SATURDAY","TOTAL_SATURDAY_ODD","TOTAL_SATURDAY_EVEN","TOTAL_FULL_WEEK","TOTAL_REST_DAY","TOTAL_SHIFT"];
export function validateTemplateStandards(input:unknown):TemplateStandardRule[]{
 if(input==null)return [];
 if(!Array.isArray(input)||input.length>100)throw new BadRequestException("Tối đa 100 nhóm công chuẩn.");
 const rows=input as TemplateStandardRule[];
 for(const row of rows){
  if(!row||!TEMPLATE_STANDARD_MODES.includes(row.mode)||typeof row.expression!=="string"||row.expression.length>(row.expression.trimStart().startsWith("=")?501:500)||!Array.isArray(row.departmentIds)||!Array.isArray(row.positionIds)||[...row.departmentIds,...row.positionIds].some(id=>typeof id!=="string"))throw new BadRequestException("Nhóm công chuẩn không hợp lệ.");
  if(row.mode==="custom"){
   if(templateConstantIsLiteral(row.expression)&&!templateConstantIsNumber(row.expression))throw new BadRequestException("Công chuẩn phải là số hoặc biểu thức bắt đầu bằng dấu =.");
   try{const formula=compilePayrollExpression(row.expression);if(formula.payrollOnly)throw new Error("Công chuẩn không dùng được hàm chỉ có trong bảng lương.");for(const key of formula.references)if(!keys.includes(key))throw new Error(`Từ khóa ${key} không thuộc công chuẩn.`);}catch(error){throw new BadRequestException(error instanceof Error?error.message:"Công thức công chuẩn không hợp lệ.");}
  }
  if(row.mode==="cycle_sunday_adjustment"&&(!/^\d+(\.\d+)?$/.test(row.expression)||Number(row.expression)>62))throw new BadRequestException("Số ngày trừ thêm phải từ 0 đến 62.");
 }
 // Equally specific overlapping groups have no reliable winner: require the user to resolve them.
 const share=(a:string[],b:string[])=>!a.length||!b.length||a.some(id=>b.includes(id));
 const score=(row:TemplateStandardRule)=>Number(Boolean(row.departmentIds.length))*2+Number(Boolean(row.positionIds.length));
 for(let a=0;a<rows.length;a++)for(let b=a+1;b<rows.length;b++)if(score(rows[a])===score(rows[b])&&share(rows[a].departmentIds,rows[b].departmentIds)&&share(rows[a].positionIds,rows[b].positionIds))throw new BadRequestException("Có nhóm công chuẩn trùng đối tượng và mức ưu tiên.");
 return rows;
}
export function templateStandardFor(rules:TemplateStandardRule[],person:{departmentId:string;positionId:string|null},dates:string[],workWeekdays:number[],scheduledShifts:number){
 const candidates=rules.filter(rule=>(!rule.departmentIds.length||rule.departmentIds.includes(person.departmentId))&&(!rule.positionIds.length||Boolean(person.positionId&&rule.positionIds.includes(person.positionId))));
 const score=(row:TemplateStandardRule)=>Number(Boolean(row.departmentIds.length))*2+Number(Boolean(row.positionIds.length));
 const rule=candidates.sort((a,b)=>score(b)-score(a))[0];if(!rule||!dates.length)return null;
 let period=dates;
 if(rule.mode.startsWith("start_")||rule.mode.startsWith("end_")){
  const month=(rule.mode.startsWith("start_")?dates[0]:dates[dates.length-1]).slice(0,7);
  const [y,m]=month.split("-").map(Number);period=datesBetween(month+"-01",new Date(Date.UTC(y,m,0)).toISOString().slice(0,10));
 }
 const sunday=period.filter(date=>new Date(date).getUTCDay()===0).length,saturday=period.filter(date=>new Date(date).getUTCDay()===6).length;
 const restDays=period.filter(date=>!workWeekdays.includes(new Date(date).getUTCDay()||7)).length;
 let units:number;
 if(rule.mode==="scheduled_shifts")units=scheduledShifts;
 else if(rule.mode==="cycle_rest_days")units=period.length-restDays;
 else if(rule.mode==="cycle_half_saturday")units=period.length-sunday-saturday/2;
 else if(rule.mode==="cycle_sunday_adjustment")units=period.length-sunday-Number(rule.expression);
 else if(rule.mode==="custom"){
  if(templateConstantIsLiteral(rule.expression)&&!templateConstantIsNumber(rule.expression))return {units:null,issue:"Công chuẩn phải là số hoặc biểu thức bắt đầu bằng dấu =."};
  try{const values={...templateCalendarTotals(period),TOTAL_REST_DAY:restDays,TOTAL_SHIFT:scheduledShifts};units=payrollNumeric(compilePayrollExpression(rule.expression).evaluate(new Map(Object.entries(values).map(([key,value])=>[key,new Prisma.Decimal(value)])))).toNumber();}catch{return {units:null,issue:"Công thức công chuẩn lỗi tại kỳ này."};}
 }else units=period.length-sunday-(rule.mode.endsWith("weekend")?saturday:0);
 return Number.isFinite(units)&&units>=0&&units<=10000?{units:Math.round(units*10000)/10000,issue:null}:{units:null,issue:"Công chuẩn ngoài giới hạn cho phép."};
}
