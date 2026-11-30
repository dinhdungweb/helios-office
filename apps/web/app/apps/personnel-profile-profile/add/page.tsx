import { PersonnelProfileCreateBoard } from "@/components/user/personnel-profile-create-board";
import { UserFrame } from "@/components/user/user-frame";
import { getEmployeeCreateData } from "@/lib/employee-profile-api";
import { getSalaryComponents } from "@/lib/salary-profiles-api";
import { getContractTypes } from "@/lib/personnel-contract-directory-api";

export default async function PersonnelProfileCreatePage() {
  const [data, salaryComponents, contractTypes] = await Promise.all([getEmployeeCreateData(), getSalaryComponents(), getContractTypes()]);

  return (
    <UserFrame activeModule="hcns-employees" showSearch title="Tạo mới hồ sơ nhân sự">
      <PersonnelProfileCreateBoard data={data} salaryComponents={salaryComponents.ok ? salaryComponents.data : []} contractTypes={contractTypes} />
    </UserFrame>
  );
}
