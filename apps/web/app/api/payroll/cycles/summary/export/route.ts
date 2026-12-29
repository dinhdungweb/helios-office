import { exportPayrollList } from "@/lib/payroll-list-export";

export function POST(request: Request) {
  return exportPayrollList(request, "cycleIds", "payroll-cycles/summary/export");
}
