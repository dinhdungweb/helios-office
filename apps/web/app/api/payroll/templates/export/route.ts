import { exportPayrollList } from "@/lib/payroll-list-export";

export function POST(request: Request) {
  return exportPayrollList(request, "templateIds", "payroll-templates/export");
}
