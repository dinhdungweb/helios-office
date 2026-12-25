import {parsePayrollNumber} from "../payroll/payroll-expression";
import {compileAttendanceExpression} from "./attendance-template-expression";

export const templateConstantIsLiteral=(value:string)=>!value.trimStart().startsWith("=");
export const templateConstantIsNumber=(value:string)=>/^-?\d+(?:\.\d+)?$/.test(value.trim());

// Trial MONTH/CONST is an Excel cell: only '=' starts an expression. In
// particular TOTAL_DAY, SUM(...) and a quoted word are otherwise literal text.
export function compileTemplateConstant(value:string,sheet?:string):ReturnType<typeof compileAttendanceExpression>{
 if(!templateConstantIsLiteral(value))return compileAttendanceExpression(value,sheet);
 if(!value.trim()||value.length>500)throw new Error("Giá trị hằng số cần có từ 1 đến 500 ký tự.");
 const literal=templateConstantIsNumber(value)?parsePayrollNumber(value.trim()):value;
 return {references:new Set<string>(),tableReferences:[],tokens:[],evaluate:()=>literal};
}
