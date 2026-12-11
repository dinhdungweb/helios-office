import type {EmployeeFieldDefinition} from "@/lib/employee-fields";
import {employeeFieldCatalog,employeeFieldReference} from "@/lib/employee-fields";
import css from "../admin/employee-fields.module.css";

export function EmployeeCustomValueDisplay({field,value,labels}:{field:EmployeeFieldDefinition;value:unknown;labels:Record<string,string>}){
 if(field.type==="tableplus"){
  const rows=Array.isArray(value)?value as Record<string,unknown>[]:[];
  if(!rows.length)return <span className={css.readValue}>Không tìm thấy kết quả nào</span>;
  return <div className={css.tableValues}><div className={css.tableScroll}><table><thead><tr>{field.children.map(child=><th key={child.id}>{child.name}</th>)}</tr></thead><tbody>{rows.map((row,index)=><tr key={index}>{field.children.map(child=><td key={child.id}><EmployeeCustomValueDisplay field={child} value={row[child.id!]} labels={labels}/></td>)}</tr>)}</tbody></table></div></div>;
 }
 if(value==null||value===""||Array.isArray(value)&&!value.length)return <span className={css.readValue}>--</span>;
 const parts=(Array.isArray(value)?value:[value]).map(String);
 if(employeeFieldReference(field.type)){
  const type=field.type==="user"||field.type==="users"?"user":field.type==="department"?"department":field.objectType;
  return <span className={css.readValue}>{parts.map(id=>labels[type+":"+id]??"--").join(", ")}</span>;
 }
 if(employeeFieldCatalog(field.type))return <span className={css.readValue}>{parts.map(id=>field.options.find(option=>option.value===id)?.label??"--").join(", ")}</span>;
 if(field.type==="date")return <span className={css.readValue}>{parts[0].split("-").reverse().join("/")}</span>;
 if(field.type==="monthyear")return <span className={css.readValue}>{parts[0].slice(5)+"/"+parts[0].slice(0,4)}</span>;
 if(field.type==="editor")return <div className={css.readValue} dangerouslySetInnerHTML={{__html:parts[0]}}/>;
 return <span className={css.readValue}>{parts.join(", ")}</span>;
}
