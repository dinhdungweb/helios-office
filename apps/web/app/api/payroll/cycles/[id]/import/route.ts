import { proxyPayrollUpload } from "@/lib/payroll-upload";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const operation = new URL(request.url).searchParams.get("mode") === "notes" ? "import-notes" : "import";
  return proxyPayrollUpload(request, `/payroll-cycles/${encodeURIComponent(id)}/${operation}`, 4 * 1024 * 1024);
}
