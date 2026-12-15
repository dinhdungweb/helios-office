import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
export async function GET(request: Request) {
  const token = await getSessionAccessToken();
  if (!token) return new Response(null, { status: 401, headers });
  const params = new URL(request.url).searchParams;
  const query = new URLSearchParams();
  for (const key of ["employeeId", "month", "templateId", "segmentFrom"]) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  try {
    const upstream = await fetch(getApiBaseUrl() + "/attendance-templates/calculation-file?" + query, {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: request.signal,
    });
    if (!upstream.ok)
      return new Response(null, { status: upstream.status < 500 ? upstream.status : 502, headers });
    const result = new Headers(headers);
    for (const key of ["content-disposition", "content-type"]) {
      const value = upstream.headers.get(key);
      if (value) result.set(key, value);
    }
    return new Response(upstream.body, { headers: result });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
