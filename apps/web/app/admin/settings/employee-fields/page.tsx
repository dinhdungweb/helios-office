import {EmployeeFieldWorkspace} from "@/components/admin/employee-field-workspace";
import {EmployeeFieldCreateTrigger,EmployeeFieldsBoard} from "@/components/admin/employee-fields-board";
import {getEmployeeFields} from "@/lib/employee-field-actions";
import {MagnifyingGlass} from "@/lib/icons";
import css from "@/components/admin/employee-fields.module.css";

export default async function EmployeeFieldsPage({searchParams}:{searchParams?:Promise<{q?:string}>}){
 const [result,params]=await Promise.all([getEmployeeFields(),searchParams??Promise.resolve({q:""})]);
 const q=params.q??"";
 return <EmployeeFieldWorkspace title={<><a href="/admin/settings/customizer">Tùy biến</a> / Hồ sơ nhân sự</>} quickCreateAction={result.ok&&result.data.canManage?<EmployeeFieldCreateTrigger/>:undefined} search={<form className={css.search} action="/admin/settings/employee-fields"><MagnifyingGlass size={17}/><input type="search" name="q" defaultValue={q} placeholder="Tìm kiếm" aria-label="Tìm trường tùy chỉnh"/></form>}><EmployeeFieldsBoard data={result.ok?result.data:undefined} error={result.ok?undefined:result.error} query={q}/></EmployeeFieldWorkspace>;
}
