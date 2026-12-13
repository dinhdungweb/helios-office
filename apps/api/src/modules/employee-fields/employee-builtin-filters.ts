import {createHash} from "node:crypto";
import type {EmployeeFieldDefinition} from "./employee-field-values";
import type {EmployeeFieldView} from "./employee-fields.service";

// Backed by typed HR records. This namespace is immutable and is never looked
// up as an arbitrary profileData property or editable EmployeeField row.
export const EMPLOYEE_BUILTIN_FILTERS={
 nationalId:{name:"Số CMT/CC/CCCD",type:"char"},
 nationalIdIssuedOn:{name:"Ngày cấp CCCD",type:"date"},
 nationalIdIssuedPlace:{name:"Nơi cấp CCCD",type:"country"},
 nationalIdFrontImage:{name:"Ảnh CCCD/CMND mặt trước",type:"options"},
 nationalIdBackImage:{name:"Ảnh CCCD/CMND mặt sau",type:"options"},
 passportIssuedOn:{name:"Ngày cấp hộ chiếu",type:"date"},
 passportExpiresOn:{name:"Ngày hết hạn",type:"date"},
 passportIssuedPlace:{name:"Nơi cấp hộ chiếu",type:"options"},
 passportType:{name:"Loại hộ chiếu",type:"options"},
 passportNumber:{name:"Số hộ chiếu",type:"char"},
 taxCode:{name:"Mã số thuế cá nhân",type:"char"},
 bankNumber:{name:"Số tài khoản",type:"char"},
 bankAccountName:{name:"Tên tài khoản",type:"char"},
 bankName:{name:"Ngân hàng",type:"options"},
 employmentLeaveReason:{name:"Lý do nghỉ",type:"options"},
 temporaryLeaveFrom:{name:"Nghỉ việc từ ngày",type:"date"},
 temporaryLeaveTo:{name:"Nghỉ việc đến ngày",type:"date"},
 returnedToWorkOn:{name:"Ngày quay trở lại làm việc",type:"date"},
 labels:{name:"Nhãn",type:"options"},
 certificateType:{name:"[Chứng chỉ] Loại chứng chỉ",type:"options"},
 educationInstitution:{name:"Nơi đào tạo",type:"char"},
 linkedAccount:{name:"Tài khoản 1Office",type:"users"},
 probationExpiresOn:{name:"Ngày hết hạn thử việc",type:"date"},
 plannedDepartureOn:{name:"Ngày dự kiến nghỉ việc",type:"date"},
 positionSalary:{name:"Lương vị trí",type:"money"},
 legalEntity:{name:"Pháp nhân",type:"char"},
 signatureActive:{name:"Trạng thái chữ ký số",type:"options"},
 signatureIssuedOn:{name:"Ngày cấp chữ ký số",type:"date"},
 signatureCreated:{name:"Chữ ký số",type:"options"},
 salaryEffectiveDate:{name:"Ngày điều chỉnh lương",type:"date"},
 profileCreatedBy:{name:"Người tạo",type:"users"},
 profileUpdatedBy:{name:"Người sửa.",type:"users"},
 attachmentCount:{name:"Số lượng file đính kèm",type:"integer"}
} as const;
export type EmployeeBuiltinFilterKey=keyof typeof EMPLOYEE_BUILTIN_FILTERS;
export const employeeBuiltinFilterKey=(ref:string):EmployeeBuiltinFilterKey|null=>ref.startsWith("builtin:")&&Object.hasOwn(EMPLOYEE_BUILTIN_FILTERS,ref.slice(8))?ref.slice(8) as EmployeeBuiltinFilterKey:null;
export const isEmployeeBuiltinFilterRef=(ref:unknown):ref is string=>typeof ref==="string"&&employeeBuiltinFilterKey(ref)!==null;
export const employeeBuiltinCatalog=(key:EmployeeBuiltinFilterKey)=>["options","country"].includes(EMPLOYEE_BUILTIN_FILTERS[key].type);
export const employeeBuiltinPiiNumber=(key:EmployeeBuiltinFilterKey)=>["nationalId","passportNumber","taxCode","bankNumber"].includes(key);
export const employeeBuiltinFixedOptions=(key:EmployeeBuiltinFilterKey)=>
 key==="signatureActive"?[{value:"0",label:"Chưa kích hoạt",description:""},{value:"1",label:"Kích hoạt",description:""}]:
 key==="signatureCreated"?[{value:"0",label:"Chưa tạo",description:""},{value:"1",label:"Đã tạo",description:""}]:
 ["nationalIdFrontImage","nationalIdBackImage"].includes(key)?[{value:"1",label:"Đã có",description:""},{value:"0",label:"Chưa có",description:""}]:null;
export function employeeBuiltinOptionValue(key:EmployeeBuiltinFilterKey,value:string){
 if(key==="certificateType"||key==="labels"||key==="employmentLeaveReason"||employeeBuiltinFixedOptions(key))return value;
 return "b:"+createHash("sha256").update(key+"\0"+value).digest("hex");
}
export function employeeBuiltinFilterDefinitions(catalogs:Partial<Record<EmployeeBuiltinFilterKey,string[]>>={},references:Partial<Record<EmployeeBuiltinFilterKey,{value:string;label:string;description?:string}[]>>={}):EmployeeFieldView[]{
 return (Object.entries(EMPLOYEE_BUILTIN_FILTERS) as [EmployeeBuiltinFilterKey,typeof EMPLOYEE_BUILTIN_FILTERS[EmployeeBuiltinFilterKey]][]).map(([key,definition],index)=>{
  const field:EmployeeFieldDefinition={...definition,required:false,multiple:key==="labels",sortOrder:index,hint:"",placeholder:definition.type==="country"?"tìm kiếm":definition.type==="options"?"Chọn nhiều":"",options:employeeBuiltinFixedOptions(key)??references[key]?.map(option=>({...option,description:option.description??""}))??(catalogs[key]??[]).map(value=>({value:employeeBuiltinOptionValue(key,value),label:value,description:""})),objectType:null,children:[]};
  return {...field,id:"builtin:"+key,active:true,version:1,createdAt:"1970-01-01T00:00:00Z",updatedAt:"1970-01-01T00:00:00Z"};
 });
}
