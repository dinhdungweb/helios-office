import "server-only";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function proxyPayrollUpload(request: Request, path: string, maxBytes: number) {
  const token = await getSessionAccessToken();
  if (!token) return new Response(null, { status: 401, headers });
  const contentType = request.headers.get("content-type");
  if (!contentType?.startsWith("multipart/form-data;") || !request.body) {
    return new Response(null, { status: 400, headers });
  }
  if (Number(request.headers.get("content-length")) > maxBytes + 32 * 1024) {
    return new Response(null, { status: 413, headers });
  }

  try {
    const init: RequestInit & { duplex: "half" } = {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": contentType },
      body: request.body, duplex: "half", cache: "no-store", redirect: "error"
    };
    const upstream = await fetch(`${getApiBaseUrl()}${path}`, init);
    if (upstream.status >= 500) return new Response(null, { status: 502, headers });
    return new Response(upstream.body, {
      status: upstream.status, headers: { ...headers, "Content-Type": "application/json" }
    });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
