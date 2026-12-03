import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export async function GET(request: Request) {
  const token = await getSessionAccessToken();
  const headers = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  if (!token) return new Response(null, { status: 401, headers });
  try {
    const path = new URL(request.url).searchParams.has("template") ? "import/template" : "export";
    const upstream = await fetch(`${getApiBaseUrl()}/payroll-products/${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", redirect: "error" });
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
