import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const token = await getSessionAccessToken();
  if (!token) return new Response("Vui lòng đăng nhập.", { status: 401 });
  const { id } = await params;
  if (!/^[\w-]+$/.test(id)) return new Response(null, { status: 400 });
  const query = new URL(request.url).searchParams;
  const url = new URL(getApiBaseUrl() + "/contracts/" + id + "/scans");
  url.searchParams.set("ids", query.get("ids") ?? "");
  if (query.get("inline") === "1") url.searchParams.set("inline", "1");
  const response = await fetch(url, { headers: { Authorization: "Bearer " + token }, cache: "no-store", redirect: "error" });
  if (!response.ok) return new Response("Không mở được bản scan hoặc bạn không có quyền xem.", { status: response.status });
  return new Response(response.body, { headers: {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Content-Type": response.headers.get("Content-Type") ?? "application/octet-stream",
    "Content-Disposition": response.headers.get("Content-Disposition") ?? "attachment"
  } });
}
