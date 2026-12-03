import { SalaryBoard } from "@/components/user/salary-board";
import { UserFrame } from "@/components/user/user-frame";

export default async function UserPayrollPage({ searchParams }: { searchParams?: Promise<{ cycle?: string; year?: string }> }) {
  const params = await searchParams;
  return (
    <UserFrame activeModule="payroll">
      <SalaryBoard cycle={typeof params?.cycle === "string" ? params.cycle : undefined} year={typeof params?.year === "string" ? params.year : undefined} />
    </UserFrame>
  );
}
