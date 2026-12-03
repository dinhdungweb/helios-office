import { proxyPayrollUpload } from "@/lib/payroll-upload";

export async function POST(request: Request, { params }: { params: Promise<{ operation: string }> }) {
  const { operation } = await params;
  if (operation !== "preview" && operation !== "commit") return new Response(null, { status: 404 });
  return proxyPayrollUpload(request, `/payroll-cycles/import/${operation}`, 4 * 1024 * 1024);
}
