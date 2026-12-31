import {BadRequestException} from "@nestjs/common";
import {randomUUID} from "node:crypto";
import {cleanTemplateNote} from "../attendance/attendance-template-note";

// HR-35: the field types and option value/label distinction observed in Trial's Customizer.
export const EMPLOYEE_FIELD_TYPES=["char","text","editor","integer","real","money","date","time","monthyear","month","user","users","department","objects","checkbox","radio","options","country","tableplus"] as const;
export type EmployeeFieldType=typeof EMPLOYEE_FIELD_TYPES[number];
export type EmployeeFieldOption={value:string;label:string;description:string};
export type EmployeeFieldDefinition={
 id?:string;name:string;type:EmployeeFieldType;required:boolean;multiple:boolean;sortOrder:number;
 hint:string;placeholder:string;options:EmployeeFieldOption[];
 objectType:"employee"|"department"|"contract"|"file"|null;
 children:EmployeeFieldDefinition[];defaultValue?:unknown;
 english?:{name:string;hint:string;placeholder:string};
 // "Tự lấy theo phòng ban của nhân sự": the level of the employee's department path to copy, 1 is the highest.
 autoDepartmentLevel?:number;
};
export const employeeFieldId=(value:unknown):value is string=>typeof value==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
const record=(value:unknown):Record<string,unknown>=>value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
const fail=(message:string):never=>{throw new BadRequestException(message);};
const text=(value:unknown,max:number,label:string)=>value==null?"":typeof value==="string"&&value.length<=max?value:fail(`${label} không hợp lệ.`);
const bool=(value:unknown)=>value===undefined?false:typeof value==="boolean"?value:fail("Cờ cấu hình không hợp lệ.");
export const employeeFieldMany=(field:EmployeeFieldDefinition)=>field.multiple||field.type==="checkbox"||field.type==="users";
export const employeeFieldCatalog=(type:EmployeeFieldType)=>["checkbox","radio","options","country"].includes(type);
export const employeeFieldReference=(type:EmployeeFieldType)=>["user","users","department","objects"].includes(type);

export function normalizeEmployeeField(raw:unknown,child=false):EmployeeFieldDefinition{
 const value=record(raw),type=value.type as EmployeeFieldType;
 if(!EMPLOYEE_FIELD_TYPES.includes(type)||child&&type==="tableplus")fail("Kiểu trường không hợp lệ; bảng con không được lồng thêm bảng.");
 const name=text(value.name,200,"Tên trường").trim();if(!name)fail("Nhập tên trường hiển thị.");
 const sortOrder=value.sortOrder??0;if(!Number.isInteger(sortOrder)||Number(sortOrder)<0||Number(sortOrder)>100000)fail("Thứ tự không hợp lệ.");
 const options=Array.isArray(value.options)?value.options:[];
 if(options.length>500)fail("Mỗi trường có tối đa 500 lựa chọn.");
 const normalized=options.map(rawOption=>{
  const option=record(rawOption),key=text(option.value,100,"Giá trị thực").trim(),label=text(option.label,200,"Giá trị hiển thị").trim();
  if(!key||!label)fail("Nhập cả giá trị thực và giá trị hiển thị của lựa chọn.");
  return {value:key,label,description:text(option.description,1000,"Mô tả")};
 });
 if(new Set(normalized.map(option=>option.value)).size!==normalized.length)fail("Giá trị thực của các lựa chọn không được trùng nhau.");
 if(employeeFieldCatalog(type)&&!normalized.length)fail("Thêm ít nhất một lựa chọn.");
 const objectType=value.objectType??null;
 if(type==="objects"&&!["employee","department","contract","file"].includes(String(objectType)))fail("Chọn đối tượng được liên kết.");
 const rawChildren=Array.isArray(value.children)?value.children:[];
 if(rawChildren.length>30||type==="tableplus"&&!rawChildren.length)fail("Bảng cần có từ 1 đến 30 trường con.");
 const children=type==="tableplus"?rawChildren.map(rawChild=>{
  const definition=normalizeEmployeeField(rawChild,true),id=record(rawChild).id;
  if(id!==undefined&&!employeeFieldId(id))fail("ID trường con không hợp lệ.");
  return {...definition,id:id as string|undefined??randomUUID()};
 }):[];
 if(new Set(children.map(field=>field.id)).size!==children.length)fail("ID trường con không được trùng nhau.");
 const field:EmployeeFieldDefinition={name,type,required:bool(value.required),multiple:bool(value.multiple),sortOrder:Number(sortOrder),hint:text(value.hint,1000,"Gợi ý"),placeholder:text(value.placeholder,200,"Placeholder"),options:employeeFieldCatalog(type)?normalized:[],objectType:type==="objects"?objectType as EmployeeFieldDefinition["objectType"]:null,children};
 if(value.english!==undefined){const english=record(value.english);field.english={name:text(english.name,200,"Tên tiếng Anh"),hint:text(english.hint,1000,"Gợi ý tiếng Anh"),placeholder:text(english.placeholder,200,"Placeholder tiếng Anh")};}
 if(field.multiple&&!["user","users","department","objects","options","country","checkbox"].includes(type))fail("Kiểu trường này không hỗ trợ chọn nhiều.");
 if(type==="department"&&!child&&value.autoDepartmentLevel!=null){
  const level=Number(value.autoDepartmentLevel);
  if(!Number.isInteger(level)||level<1||level>10)fail("Chọn Lấy phòng ban cấp từ 1 đến 10.");
  // Nobody types this field, so it cannot be required or hold several departments.
  field.autoDepartmentLevel=level;field.required=false;field.multiple=false;
 }
 if(Object.hasOwn(value,"defaultValue"))field.defaultValue=normalizeEmployeeFieldValue({...field,required:false},value.defaultValue);
 return field;
}

export function normalizeEmployeeFieldValue(field:EmployeeFieldDefinition,raw:unknown):unknown{
 const empty=raw===null||raw===undefined||raw===""||Array.isArray(raw)&&raw.length===0;
 if(empty){if(field.required)fail(`Nhập ${field.name}.`);return null;}
 if(field.type==="tableplus"){
  if(!Array.isArray(raw)||raw.length>200)fail(`${field.name}: tối đa 200 dòng.`);
  const ids=new Set(field.children.map(child=>child.id!));
  return (raw as unknown[]).map(item=>{
   const row=record(item);if(Object.keys(row).some(id=>!ids.has(id)))fail(`${field.name}: trường con không tồn tại.`);
   return Object.fromEntries(field.children.map(child=>[child.id!,normalizeEmployeeFieldValue(child,Object.hasOwn(row,child.id!)?row[child.id!]:child.defaultValue)]));
  });
 }
 if(employeeFieldMany(field)){
  if(!Array.isArray(raw)||raw.length>500)fail(`${field.name}: danh sách lựa chọn không hợp lệ.`);
  const scalar={...field,multiple:false,type:field.type==="users"?"user":field.type==="checkbox"?"radio":field.type} as EmployeeFieldDefinition;
  return [...new Set((raw as unknown[]).map(value=>normalizeEmployeeFieldValue(scalar,value)))];
 }
 if(Array.isArray(raw)||typeof raw==="object")fail(`${field.name}: giá trị không hợp lệ.`);
 if(typeof raw==="number"&&Number.isInteger(raw)&&!Number.isSafeInteger(raw))fail(`${field.name}: số lớn phải được gửi dưới dạng chuỗi để giữ chính xác.`);
 const value=typeof raw==="number"&&Number.isFinite(raw)?String(raw):typeof raw==="string"?raw:fail(`${field.name}: giá trị không hợp lệ.`);
 if(value.length>4000)fail(`${field.name}: tối đa 4000 ký tự.`);
 if(["integer","real","money"].includes(field.type)){
  const pattern=field.type==="integer"?/^-?\d+$/:/^-?\d+(?:\.\d+)?$/;
  if(value.length>200||!pattern.test(value.trim()))fail(`${field.name}: nhập số hợp lệ.`);
  // Preserve decimal strings; money and large integers must not pass through floating point.
  return value.trim();
 }
 if(field.type==="date"&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<"1900-01-01"||value>"2199-12-31"||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))fail(`${field.name}: ngày không hợp lệ.`);
 if(field.type==="time"&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))fail(`${field.name}: giờ không hợp lệ.`);
 if(field.type==="monthyear"&&!/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(value))fail(`${field.name}: tháng năm không hợp lệ.`);
 if(field.type==="month"&&!/^(?:[1-9]|1[0-2])$/.test(value))fail(`${field.name}: tháng không hợp lệ.`);
 if(employeeFieldCatalog(field.type)&&!field.options.some(option=>option.value===value))fail(`${field.name}: lựa chọn không tồn tại.`);
 // Existing employees/accounts also have stable legacy IDs (e.g. emp-001).
 // Existence and scope are checked in the service, rather than assuming UUIDs.
 if(employeeFieldReference(field.type)&&(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,199}$/.test(value)))fail(`${field.name}: đối tượng không hợp lệ.`);
 return field.type==="editor"?cleanTemplateNote(value):value;
}

// Updating labels/order is safe. Changing a stored value's interpretation is not.
export function employeeFieldStorageShape(field:EmployeeFieldDefinition):unknown{
 return {type:field.type,multiple:employeeFieldMany(field),objectType:field.objectType,options:field.options.map(option=>option.value).sort(),children:field.children.map(child=>({id:child.id,shape:employeeFieldStorageShape(child)})).sort((a,b)=>a.id!.localeCompare(b.id!))};
}
