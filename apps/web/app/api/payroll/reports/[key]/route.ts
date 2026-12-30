import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { isPayrollReportKey, payrollReportQuery } from "@/lib/payroll-reports";

const responseHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!isPayrollReportKey(key)) return new Response(null, { status: 404, headers: responseHeaders });
  const token = await getSessionAccessToken();
  if (!token) return new Response(null, { status: 401, headers: responseHeaders });
  try {
    const query = payrollReportQuery(Object.fromEntries(new URL(request.url).searchParams));
    const upstream = await fetch(`${getApiBaseUrl()}/payroll-reports/${key}/export?${query}`, {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store", redirect: "error"
    });
    if (!upstream.ok) return new Response(null, { status: upstream.status < 500 ? upstream.status : 502, headers: responseHeaders });
    const headers = new Headers(responseHeaders);
    for (const name of ["content-type", "content-disposition", "content-length"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { headers });
  } catch {
    return new Response(null, { status: 502, headers: responseHeaders });
  }
}
