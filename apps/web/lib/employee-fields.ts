export const EMPLOYEE_FIELD_TYPES=[
 {value:"char",label:"Chuỗi ký tự"},{value:"text",label:"Văn bản"},{value:"editor",label:"Soạn thảo"},
 {value:"integer",label:"Số nguyên"},{value:"real",label:"Số thực"},{value:"money",label:"Tiền tệ"},
 {value:"date",label:"Ngày tháng năm"},{value:"time",label:"Giờ"},{value:"monthyear",label:"Tháng năm"},{value:"month",label:"Tháng"},
 {value:"user",label:"Người dùng"},{value:"users",label:"Tập người dùng"},{value:"department",label:"Phòng ban"},{value:"objects",label:"Đối tượng hệ thống"},
 {value:"checkbox",label:"Checklist"},{value:"radio",label:"Radio"},{value:"options",label:"Danh sách"},{value:"country",label:"Địa điểm"},{value:"tableplus",label:"Bảng nhiều dòng"}
] as const;
export type EmployeeFieldType=typeof EMPLOYEE_FIELD_TYPES[number]["value"];
export type EmployeeFieldOption={value:string;label:string;description:string};
export type EmployeeFieldDefinition={id?:string;name:string;type:EmployeeFieldType;required:boolean;multiple:boolean;sortOrder:number;hint:string;placeholder:string;options:EmployeeFieldOption[];objectType:"employee"|"user"|"department"|"contract"|"file"|null;children:EmployeeFieldDefinition[];defaultValue?:unknown;english?:{name:string;hint:string;placeholder:string};autoDepartmentLevel?:number};
export type EmployeeField=EmployeeFieldDefinition&{id:string;active:boolean;version:number;createdAt:string;updatedAt:string;creatorName?:string|null;updaterName?:string|null};
export type EmployeeFieldValue={fieldId:string;fieldVersion:number;version:number;value:unknown};
export type EmployeeCustomValues={fields:EmployeeField[];values:EmployeeFieldValue[];referenceLabels:Record<string,string>;canManage:boolean};
export type EmployeeFieldCatalog={items:EmployeeField[];canManage:boolean;canWriteValues?:boolean};
export const employeeFieldCatalog=(type:EmployeeFieldType)=>["checkbox","radio","options","country"].includes(type);
export const employeeFieldReference=(type:EmployeeFieldType)=>["user","users","department","objects"].includes(type);
export const employeeFieldMany=(field:EmployeeFieldDefinition)=>field.multiple||field.type==="checkbox"||field.type==="users";
export const emptyEmployeeField=(type:EmployeeFieldType):EmployeeFieldDefinition=>({name:"",type,required:false,multiple:false,sortOrder:0,hint:"",placeholder:"",options:employeeFieldCatalog(type)?[{value:crypto.randomUUID(),label:"",description:""}]:[],objectType:type==="objects"?"employee":null,children:[],english:{name:"",hint:"",placeholder:""}});
