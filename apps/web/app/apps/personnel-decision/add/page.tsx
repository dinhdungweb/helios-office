import { DecisionCreateBoard } from "@/components/user/personnel-decision-boards";
import { UserFrame } from "@/components/user/user-frame";
import { getContractFormOptions } from "@/lib/contract-form-options";
import { canManageSalary } from "@/lib/salary-permission";

export default async function PersonnelDecisionCreatePage({ searchParams }: { searchParams?: Promise<{ employeeId?: string }> }) {
  const params = searchParams ? await searchParams : undefined;
  const [options, canSetSalary] = await Promise.all([getContractFormOptions(), canManageSalary()]);
  return (
    <UserFrame activeModule="hcns-decisions" showSearch title="Tạo mới quyết định">
      <DecisionCreateBoard options={options} presetEmployeeId={params?.employeeId} canSetSalary={canSetSalary} />
    </UserFrame>
  );
}
