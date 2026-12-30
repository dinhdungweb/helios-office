import {getReceiptsAction} from "@/lib/personnel-category-actions";
import { PersonnelProfileCreateBoard } from "@/components/user/personnel-profile-create-board";
import { UserFrame } from "@/components/user/user-frame";
import { getEmployeeCreateData } from "@/lib/employee-profile-api";
import { getSalaryComponents } from "@/lib/salary-profiles-api";
import { getContractTypes } from "@/lib/personnel-contract-directory-api";
import { canManageSalary } from "@/lib/salary-permission";

import {getEmployeeForEdit} from "@/lib/employee-directory-api";
import {notFound} from "next/navigation";

export default async function PersonnelProfileCreatePage({searchParams}:{searchParams?:Promise<{copy?:string}>}) {
  const id=(await searchParams)?.copy;
  if(id!==undefined && (typeof id!=="string"||!/^[-a-zA-Z0-9_]{1,128}$/.test(id)))notFound();
  const source=id?await getEmployeeForEdit(id).catch(()=>null):null;
  if(id&&(!source?.profileData||source.id!==id))notFound();
  const copy=source?{
    fullName:source.fullName, departmentId:source.departmentId, positionId:source.positionId,
    jobTitleId:source.jobTitleId,managerId:source.managerId,employeeType:source.employeeType
  }:undefined;
  const [data, salaryComponents, contractTypes, canSetSalary] = await Promise.all([getEmployeeCreateData(), getSalaryComponents(), getContractTypes(), canManageSalary()]);

  return (
    <UserFrame activeModule="hcns-employees" showSearch title={copy?"Nhân bản hồ sơ nhân sự":"Tạo mới hồ sơ nhân sự"}>
      <PersonnelProfileCreateBoard key={id??"new"} copy={copy} receipts={await getReceiptsAction()} data={data} salaryComponents={salaryComponents.ok ? salaryComponents.data : []} contractTypes={contractTypes} canSetSalary={canSetSalary} />
    </UserFrame>
  );
}
