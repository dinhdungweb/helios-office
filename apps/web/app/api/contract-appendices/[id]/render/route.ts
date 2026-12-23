import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const origin = request.headers.get("origin");
  if (
    !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "") ||
    (origin && (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host"))) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 403 });
  const token = await getSessionAccessToken();
  if (!token) return new Response(null, { status: 401 });
  const input = await request.json().catch(() => null);
  if (
    !/^[\w-]+$/.test(id) ||
    typeof input?.templateId !== "string" ||
    !/^[\w-]{1,80}$/.test(input.templateId) ||
    !["word", "pdf", "preview"].includes(input.format)
  )
    return new Response(null, { status: 400 });
  const result = await fetch(`${getApiBaseUrl()}/contract-appendices/${id}/render`, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ templateId: input.templateId, format: input.format })
  });
  if (!result.ok) return new Response(null, { status: result.status });
  return new Response(result.body, {
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": result.headers.get("content-type") ?? "application/octet-stream",
      "Content-Disposition": input.format === "preview" ? "inline" : "attachment"
    }
  });
}
