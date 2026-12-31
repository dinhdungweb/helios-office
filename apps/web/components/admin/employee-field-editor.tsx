"use client";
import {useEffect,useId,useRef,useState,useTransition,type ReactNode} from "react";
import {FormCheckbox,FormSelect} from "@/components/ui/form-controls";
import {FormInput,ModalDialog} from "@/components/ui/primitives";
import {EmployeeCustomValueInput} from "@/components/user/employee-custom-value-input";
import {Plus,X} from "@/lib/icons";
import {saveEmployeeField} from "@/lib/employee-field-actions";
import {EMPLOYEE_FIELD_TYPES,employeeFieldCatalog,emptyEmployeeField,type EmployeeField,type EmployeeFieldDefinition,type EmployeeFieldType} from "@/lib/employee-fields";
import css from "./employee-fields.module.css";

function FloatingInput({label,value,onChange,required=false,inputMode="text"}:{label:string;value:string;onChange:(value:string)=>void;required?:boolean;inputMode?:"text"|"numeric"}){
 const id=useId();return <div className={css.floating}><FormInput id={id} value={value} onChange={event=>onChange(event.target.value)} placeholder=" " required={required} inputMode={inputMode}/><label htmlFor={id}>{label}{required&&<b> *</b>}</label></div>;
}
const departmentLevels=Array.from({length:10},(_,index)=>({value:String(index+1),label:`Cấp ${index+1}${index?"":" (cao nhất)"}`}));
function Group({title,children}:{title:string;children:ReactNode}){return <details open className={css.group}><summary>{title}</summary><div>{children}</div></details>;}

function DefinitionEditor({field,onChange,child=false}:{field:EmployeeFieldDefinition;onChange:(field:EmployeeFieldDefinition)=>void;child?:boolean}){
 const set=(patch:Partial<EmployeeFieldDefinition>)=>onChange({...field,...patch});
 const [language,setLanguage]=useState("vi");
 const automatic=field.autoDepartmentLevel!=null;
 const multiple=["user","users","department","objects","checkbox","options","country"].includes(field.type);
 return <>
  <div className={css.editorTabs} role="tablist" aria-label={child?`Ngôn ngữ ${field.name}`:"Ngôn ngữ trường"}><button type="button" role="tab" aria-selected={language==="vi"} onClick={()=>setLanguage("vi")}>CÀI ĐẶT</button><button type="button" role="tab" aria-selected={language==="en"} onClick={()=>setLanguage("en")}>TIẾNG ANH</button></div>
  {language==="en"?<Group title="Hiển thị ngôn ngữ tiếng Anh">{([['name','Tên trường hiển thị'],['hint','Gợi ý'],['placeholder','Placeholder']] as const).map(([key,label])=><FloatingInput key={key} label={label} value={field.english?.[key]??""} onChange={value=>set({english:{name:"",hint:"",placeholder:"",...field.english,[key]:value}})}/>)}</Group>:<>
   <Group title="Cài đặt chung">
    {field.type==="department"&&!child&&<>
     <FormCheckbox label="Tự lấy theo phòng ban của nhân sự" checked={automatic} onChange={event=>set(event.target.checked?{autoDepartmentLevel:1,required:false,multiple:false,defaultValue:null}:{autoDepartmentLevel:undefined})}/>
     {automatic&&<><div className={css.selectField}><FormSelect floating ariaLabel="Lấy phòng ban cấp" menuLabel="Lấy phòng ban cấp" placeholder="Lấy phòng ban cấp" value={String(field.autoDepartmentLevel)} onValueChange={level=>set({autoDepartmentLevel:Number(level)})} options={departmentLevels}/><span className={css.selectLabel}>Lấy phòng ban cấp</span></div>
     <p className={css.autoNote}>Trường này không nhập tay và không hiện trên form thêm/sửa hồ sơ. Hệ thống tự điền phòng ban cấp trên của nhân sự theo cấp đã chọn (cấp 1 là cấp cao nhất) và tự cập nhật khi nhân sự đổi phòng ban. Dùng để lọc, xuất Excel theo Khối, Bộ phận, Nhóm…</p></>}
    </>}
    <FloatingInput label="Tên trường hiển thị" value={field.name} onChange={name=>set({name})} required/>
    {!automatic&&<><div className={css.checkRow}><FormCheckbox label="Bắt buộc nhập" checked={field.required} onChange={event=>set({required:event.target.checked})}/>{multiple&&<FormCheckbox label="Chọn nhiều" checked={field.multiple||field.type==="users"||field.type==="checkbox"} disabled={field.type==="users"||field.type==="checkbox"} onChange={event=>set({multiple:event.target.checked})}/>}</div>
    <FloatingInput label="Thứ tự" value={String(field.sortOrder||"")} inputMode="numeric" onChange={value=>set({sortOrder:value===""?0:Number(value)})}/></>}
   </Group>
   {!automatic&&<Group title="Form hiển thị"><FloatingInput label="Gợi ý" value={field.hint} onChange={hint=>set({hint})}/><FloatingInput label="Placeholder" value={field.placeholder} onChange={placeholder=>set({placeholder})}/></Group>}
   <Group title="Cài đặt nâng cao">
    {employeeFieldCatalog(field.type)&&<>
     <FormSelect floating ariaLabel="Nguồn lựa chọn" menuLabel="Nguồn lựa chọn" placeholder="Nguồn lựa chọn" value="manual" options={[{value:"manual",label:"Nhập tay"}]} disabled/>
     <div className={css.optionRows}><div className={css.optionHead}><span>Giá trị thực *</span><span>Giá trị hiển thị *</span><span>Mô tả</span><span/></div>{field.options.map((option,index)=><div className={css.optionRow} key={index}><FormInput aria-label={`Giá trị thực ${index+1}`} value={option.value} required maxLength={100} placeholder="Nhập giá trị" onChange={event=>set({options:field.options.map((row,i)=>i===index?{...row,value:event.target.value}:row)})}/><FormInput aria-label={`Giá trị hiển thị ${index+1}`} value={option.label} required maxLength={200} placeholder="Nhập giá trị" onChange={event=>set({options:field.options.map((row,i)=>i===index?{...row,label:event.target.value}:row)})}/><FormInput aria-label={`Mô tả ${index+1}`} value={option.description} maxLength={1000} placeholder="Nhập mô tả" onChange={event=>set({options:field.options.map((row,i)=>i===index?{...row,description:event.target.value}:row)})}/><button className="icon-button" type="button" aria-label={`Xóa lựa chọn ${index+1}`} onClick={()=>set({options:field.options.filter((_,i)=>i!==index)})}><X size={17}/></button></div>)}</div>
     {field.options.length<500&&<button className="icon-button" type="button" aria-label="Thêm lựa chọn" onClick={()=>set({options:[...field.options,{value:crypto.randomUUID(),label:"",description:""}]})}><Plus size={18}/></button>}
    </>}
    {field.type==="objects"&&<FormSelect floating ariaLabel="Đối tượng hệ thống" menuLabel="Đối tượng hệ thống" placeholder="Chọn đối tượng" value={field.objectType??""} onValueChange={type=>set({objectType:type as EmployeeFieldDefinition["objectType"],defaultValue:null})} options={[{value:"employee",label:"Hồ sơ nhân sự"},{value:"department",label:"Phòng ban"},{value:"contract",label:"Hợp đồng lao động"},{value:"file",label:"Tệp đính kèm"}]}/>}
    {field.type==="tableplus"?<>
     {field.children.map((definition,index)=><details className={css.childField} open key={definition.id}><summary>{definition.name||`Trường con ${index+1}`}</summary><FormSelect ariaLabel={`Kiểu trường con ${index+1}`} menuLabel="Kiểu trường" placeholder="Kiểu trường" value={definition.type} onValueChange={type=>set({children:field.children.map((row,i)=>i===index?{...emptyEmployeeField(type as EmployeeFieldType),id:row.id,name:row.name}:row)})} options={EMPLOYEE_FIELD_TYPES.filter(type=>type.value!=="tableplus").map(type=>({...type}))}/><DefinitionEditor child field={definition} onChange={next=>set({children:field.children.map((row,i)=>i===index?next:row)})}/><button className="text-button" type="button" onClick={()=>set({children:field.children.filter((_,i)=>i!==index)})}>Xóa trường con</button></details>)}
     {field.children.length<30&&<button className="secondary-button" type="button" onClick={()=>set({children:[...field.children,{...emptyEmployeeField("char"),id:crypto.randomUUID()}]})}><Plus size={16}/> Thêm trường con</button>}
    </>:<div className={css.defaultValue}><label>Giá trị mặc định</label><EmployeeCustomValueInput field={{...field,name:"Giá trị mặc định",required:false}} value={field.defaultValue??null} onChange={defaultValue=>set({defaultValue})}/></div>}
   </Group>
  </>}
 </>;
}

export function EmployeeFieldEditor({initial,onClose,onSaved,canManage=true}:{initial?:EmployeeField;onClose:()=>void;onSaved:()=>void;canManage?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null),errorRef=useRef<HTMLParagraphElement>(null);
 const [field,setField]=useState<EmployeeFieldDefinition|null>(initial??null),[error,setError]=useState(""),[pending,start]=useTransition();
 useEffect(()=>{dialog.current?.showModal();},[]);
 useEffect(()=>{if(error){errorRef.current?.focus();errorRef.current?.scrollIntoView({block:"nearest"});}},[error]);
 const save=()=>{
  if(!field){setError("Chọn kiểu trường.");return;}
  setError("");start(async()=>{const result=await saveEmployeeField(field,initial?.active??true,initial?.id,initial?.version);if(!result.ok){setError(result.error);return;}onSaved();onClose();});
 };
 return <ModalDialog ref={dialog} title={initial?"Sửa trường":"Thêm mới"} className={css.dialog} onCloseRequest={()=>{if(!pending)onClose();}} onCancel={event=>{event.preventDefault();if(!pending)onClose();}}>
  <form onSubmit={event=>{event.preventDefault();save();}} className={css.form}>
   <div className={css.body} role="region" aria-label="Cấu hình trường" tabIndex={0}>
    <fieldset disabled={!canManage||pending}>
     <div className={css.selectField}><FormSelect floating ariaLabel="Kiểu trường" menuLabel="Kiểu trường" placeholder="Kiểu trường" value={field?.type??""} onValueChange={type=>setField(type?{...emptyEmployeeField(type as EmployeeFieldType),name:field?.name??""}:null)} options={EMPLOYEE_FIELD_TYPES.map(type=>({...type}))}/>{field&&<span className={css.selectLabel}>Kiểu trường</span>}</div>
     {field&&<DefinitionEditor field={field} onChange={setField}/>}
     {error&&<p className="account-dialog-error" role="alert" ref={errorRef} tabIndex={-1}>{error}</p>}
    </fieldset>
   </div>
   <footer className={css.footer}><button className="secondary-button" type="button" onClick={onClose} disabled={pending}>{canManage?"HỦY BỎ":"ĐÓNG"}</button>{canManage&&<button className="primary-button" type="submit" disabled={pending}>{pending?"ĐANG CẬP NHẬT…":"CẬP NHẬT"}</button>}</footer>
  </form>
 </ModalDialog>;
}
