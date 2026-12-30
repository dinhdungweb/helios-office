import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { payrollTaxQuery } from "@/lib/payroll-tax";

const responseHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (file !== "export" && file !== "form") return new Response(null, { status: 404, headers: responseHeaders });
  const token = await getSessionAccessToken();
  if (!token) return new Response(null, { status: 401, headers: responseHeaders });
  try {
    const query = payrollTaxQuery(Object.fromEntries(new URL(request.url).searchParams));
    const upstream = await fetch(`${getApiBaseUrl()}/payroll-tax/${file}?${query}`, {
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
