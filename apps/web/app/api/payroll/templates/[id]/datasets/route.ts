import { proxyPayrollUpload } from "@/lib/payroll-upload";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return proxyPayrollUpload(request, `/payroll-templates/${encodeURIComponent(id)}/datasets`, 4 * 1024 * 1024);
}
