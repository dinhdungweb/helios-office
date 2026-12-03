import { proxyPayrollUpload } from "@/lib/payroll-upload";

export function POST(request: Request) {
  return proxyPayrollUpload(request, "/payroll-products/import", 4 * 1024 * 1024);
}
