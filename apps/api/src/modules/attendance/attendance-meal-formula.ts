import {BadRequestException} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {compilePayrollExpression,payrollNumeric} from "../payroll/payroll-expression";

const shiftKeys=["WORKED_MINUTES","WORK_UNITS","PAID_LEAVE_UNITS","LATE_MINUTES","EARLY_MINUTES","STATUS"];
const overtimeKeys=["OVERTIME_MINUTES"];
export type MealSource={shiftId:string|null;workedMinutes:number;workUnits:number;paidLeaveUnits:number;lateMinutes:number;earlyMinutes:number;status:string};
type MealDay=MealSource&{overtimeMinutes:number;policySnapshot:unknown;flags:string[]};
export function compileMealFormula(expression:string,scope:"shift"|"overtime"){
  try{
    const compiled=compilePayrollExpression(expression.trim()||"0");
    const keys=scope==="shift"?shiftKeys:overtimeKeys;
    for(const ref of compiled.references)if(!keys.includes(ref))throw new Error("Từ khóa không thuộc phạm vi: "+ref);
    return (input:Record<string,number|string>)=>{
      const vars=new Map(Object.entries(input).map(([key,value])=>[key,typeof value==="number"?new Prisma.Decimal(value):value]));
      const n=payrollNumeric(compiled.evaluate(vars)).toNumber();
      if(!Number.isFinite(n)||n<0||n>1000)throw new Error("Công ăn phải là số từ 0 đến 1000.");
      return Math.round(n*100)/100;
    };
  }catch(error){throw new BadRequestException(error instanceof Error?error.message:"Công thức không hợp lệ.");}
}
function shiftVars(source:MealSource){
  return {WORKED_MINUTES:source.workedMinutes,WORK_UNITS:source.workUnits,PAID_LEAVE_UNITS:source.paidLeaveUnits,LATE_MINUTES:source.lateMinutes,EARLY_MINUTES:source.earlyMinutes,STATUS:source.status};
}
export function mealForAttendanceDay(day:MealDay,shiftFormula:ReturnType<typeof compileMealFormula>,overtimeFormula:ReturnType<typeof compileMealFormula>){
  let shift:number|null=null,overtime:number|null=null,issue:string|null=null;
  const snapshot=day.policySnapshot as {shiftParts?:MealSource[];shiftCode?:string}|null;
  try{
    if(!day.shiftId)shift=0;
    else if(day.flags.includes("manual")&&(snapshot?.shiftParts?.length??0)>1){issue="Công sửa tay nhiều ca: cần đối chiếu từng ca.";}
    else if(snapshot?.shiftParts?.length){
      shift=snapshot.shiftParts.reduce((sum,part)=>sum+shiftFormula(shiftVars(part)),0);
    }else if((day.flags.includes("multiple_shifts")||snapshot?.shiftCode?.includes(" + "))){issue="Chưa có dữ liệu riêng từng ca; cần tính lại kỳ mở.";}
    else shift=shiftFormula(shiftVars(day));
  }catch{issue="Công thức công ăn theo ca lỗi tại ngày này.";}
  try{overtime=day.overtimeMinutes>0?overtimeFormula({OVERTIME_MINUTES:day.overtimeMinutes}):0;}
  catch{issue=issue??"Công thức công ăn làm thêm lỗi tại ngày này.";}
  return {shift:shift===null?null:Math.round(shift*100)/100,overtime,total:shift===null||overtime===null?null:Math.round((shift+overtime)*100)/100,issue};
}
