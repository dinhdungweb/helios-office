import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const token = await getSessionAccessToken();
  if (!token) return new Response(null, { status: 401 });
  const { id } = await params;
  const response = await fetch(`${getApiBaseUrl()}/requests/cloud-files/${encodeURIComponent(id)}/content`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store"
  });
  if (!response.ok) return new Response(null, { status: response.status });
  return new Response(response.body, {
    headers: { "Content-Type": "application/octet-stream", "Content-Disposition": "attachment", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }
  });
}
