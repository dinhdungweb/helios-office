import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

async function handle(request: Request, { params }: { params: Promise<{ id: string; operation: string }> }) {
  const { id, operation } = await params;
  const read = request.method === "GET";
  const origin = request.headers.get("origin");
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (origin && (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host"))) ||
    (!read && !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? ""))
  )
    return new Response(null, { status: 403 });
  if (
    !/^[\w-]{1,80}$/.test(id) ||
    !(read
      ? operation === "history" || (id === "library" && ["contract", "appendix"].includes(operation))
      : ["preview", "document"].includes(operation) || (id === "list" && operation === "export"))
  )
    return new Response(null, { status: 400 });
  const token = await getSessionAccessToken();
  if (!token) return new Response(null, { status: 401 });
  const path = operation === "export" ? "export" : id + "/" + operation;
  const response = await fetch(getApiBaseUrl() + "/contract-templates/" + path, {
    method: request.method,
    cache: "no-store",
    redirect: "error",
    headers: { Authorization: "Bearer " + token, ...(read ? {} : { "Content-Type": "application/json" }) },
    body: read ? undefined : await request.text(),
  });
  if (!response.ok) return new Response(null, { status: response.status });
  return new Response(response.body, {
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": response.headers.get("content-type") ?? "application/octet-stream",
    },
  });
}
export { handle as GET, handle as POST };
