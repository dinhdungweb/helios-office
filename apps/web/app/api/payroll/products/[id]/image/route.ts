import { proxyPayrollUpload } from "@/lib/payroll-upload";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return proxyPayrollUpload(request, `/payroll-products/${encodeURIComponent(id)}/image`, 4 * 1024 * 1024);
}
