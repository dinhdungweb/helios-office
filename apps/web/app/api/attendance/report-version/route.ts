import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

const headers = { "Cache-Control": "private, no-store" };

// AT-01: keep the URL independent of Next's per-build Server Action IDs.
// The attendance API resolves the viewer's scope and locked periods.
export async function GET(request: Request) {
  const token = await getSessionAccessToken();
  if (!token) return new Response(null, { status: 401, headers });

  const params = new URL(request.url).searchParams;
  const id = params.get("id") ?? "";
  const month = params.get("month") ?? "";
  const page = params.get("page") ?? "1";
  const q = params.get("q") ?? "";
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) ||
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !/^[1-9]\d*$/.test(page) ||
      !Number.isSafeInteger(Number(page)) || q.length > 200) {
    return new Response(null, { status: 400, headers });
  }

  const query = new URLSearchParams({ month, page, limit: "50", q });
  try {
    const response = await fetch(`${getApiBaseUrl()}/attendance-templates/${id}/report-version?${query}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      redirect: "error",
      signal: request.signal,
    });
    if (!response.ok) return new Response(null, { status: response.status >= 500 ? 502 : response.status, headers });
    const { version } = await response.json();
    if (version !== null && typeof version !== "string") return new Response(null, { status: 502, headers });
    return Response.json({ version }, { headers });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
