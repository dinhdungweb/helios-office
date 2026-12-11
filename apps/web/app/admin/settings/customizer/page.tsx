import {EmployeeFieldWorkspace} from "@/components/admin/employee-field-workspace";
import {getEmployeeFields} from "@/lib/employee-field-actions";
import css from "@/components/admin/employee-fields.module.css";

export default async function CustomizerPage(){
 const result=await getEmployeeFields();
 return <EmployeeFieldWorkspace title="Quản lý đối tượng"><main className={css.objects}><h2>Nhân sự</h2>{result.ok?<a href="/admin/settings/employee-fields">Hồ sơ nhân sự ({result.data.items.length})</a>:<p className="account-dialog-error" role="alert">{result.error}</p>}</main></EmployeeFieldWorkspace>;
}
