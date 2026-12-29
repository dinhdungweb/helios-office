import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

const headers = { "Cache-Control": "private, no-store" };
const failure = (status: number) => new Response(null, { status, headers });

// AT-15: use the existing attendance endpoint so scope and locked periods are
// resolved for this session on each read, even on a tab from a previous build.
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return failure(400);

  try {
    const token = await getSessionAccessToken();
    if (!token) return failure(401);
    const response = await fetch(`${getApiBaseUrl()}/attendance/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      redirect: "error",
      signal: request.signal,
    });
    if (!response.ok) return failure([401, 403, 404].includes(response.status) ? response.status : 502);
    const day = await response.json();
    if (day?.id !== id) return failure(502);
    return Response.json(day, { headers });
  } catch {
    return failure(502);
  }
}
