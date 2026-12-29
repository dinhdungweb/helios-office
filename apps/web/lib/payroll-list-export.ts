import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

const responseHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function exportPayrollList(request: Request, idKey: "cycleIds" | "templateIds" | "productIds", path: string) {
  const token = await getSessionAccessToken();
  if (!token) return new Response(null, { status: 401, headers: responseHeaders });

  try {
    const body: unknown = await request.json().catch(() => null);
    const { [idKey]: ids, fields } = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    if (!Array.isArray(ids) || !ids.length || ids.length > 1000 || ids.some((id) => typeof id !== "string" || id.length > 80)) {
      return new Response(null, { status: 400, headers: responseHeaders });
    }
    const upstream = await fetch(`${getApiBaseUrl()}/${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ [idKey]: ids, fields }), cache: "no-store", redirect: "error"
    });
    if (!upstream.ok) {
      return new Response(null, { status: upstream.status < 500 ? upstream.status : 502, headers: responseHeaders });
    }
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
