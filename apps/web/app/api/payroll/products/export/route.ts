import { getApiBaseUrl } from "@/lib/api-base";
import { exportPayrollList } from "@/lib/payroll-list-export";
import { getSessionAccessToken } from "@/lib/auth-session";

export function POST(request: Request) {
  return exportPayrollList(request, "productIds", "payroll-products/export");
}

// The empty workbook used for Import.
export async function GET() {
  const token = await getSessionAccessToken();
  const headers = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  if (!token) return new Response(null, { status: 401, headers });
  try {
    const upstream = await fetch(`${getApiBaseUrl()}/payroll-products/import/template`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", redirect: "error" });
    if (!upstream.ok) return new Response(null, { status: upstream.status < 500 ? upstream.status : 502, headers });
    for (const key of ["content-type", "content-disposition", "content-length"]) {
      const value = upstream.headers.get(key);
      if (value) headers.set(key, value);
    }
    return new Response(upstream.body, { headers });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
