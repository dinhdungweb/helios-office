import {getReceiptsAction} from "@/lib/personnel-category-actions";
import { PersonnelProfileCreateBoard } from "@/components/user/personnel-profile-create-board";
import { UserFrame } from "@/components/user/user-frame";
import { getEmployeeCreateData } from "@/lib/employee-profile-api";
import { getSalaryComponents } from "@/lib/salary-profiles-api";
import { getContractTypes } from "@/lib/personnel-contract-directory-api";
import { canManageSalary } from "@/lib/salary-permission";

export default async function PersonnelProfileCreatePage() {
  const [data, salaryComponents, contractTypes, canSetSalary] = await Promise.all([getEmployeeCreateData(), getSalaryComponents(), getContractTypes(), canManageSalary()]);

  return (
    <UserFrame activeModule="hcns-employees" showSearch title="Tạo mới hồ sơ nhân sự">
      <PersonnelProfileCreateBoard receipts={await getReceiptsAction()} data={data} salaryComponents={salaryComponents.ok ? salaryComponents.data : []} contractTypes={contractTypes} canSetSalary={canSetSalary} />
    </UserFrame>
  );
}
