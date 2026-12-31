import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

const headers = { "Cache-Control": "private, no-store" };
const failure = (status: number) => new Response(null, { status, headers });

// AT-24: the punches and requests of one of my days. The API reads the person
// from the session, so nothing here can name another employee.
export async function GET(request: Request) {
  const date = new URL(request.url).searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return failure(400);

  try {
    const token = await getSessionAccessToken();
    if (!token) return failure(401);
    const response = await fetch(`${getApiBaseUrl()}/attendance/me/days/${date}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      redirect: "error",
      signal: request.signal,
    });
    if (!response.ok) return failure([400, 401, 403].includes(response.status) ? response.status : 502);
    const day = await response.json();
    if (day?.date !== date) return failure(502);
    return Response.json(day, { headers });
  } catch {
    return failure(502);
  }
}
