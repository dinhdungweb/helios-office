import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export async function GET(request: Request, { params }: { params: Promise<{ employeeId: string; documentId: string }> }) {
  const token = await getSessionAccessToken();
  if (!token) return new NextResponse("Hãy đăng nhập để xem tài liệu.", { status: 401 });

  const { employeeId, documentId } = await params;
  const inline = new URL(request.url).searchParams.get("inline") === "1" ? "?inline=1" : "";
  const path = `/employees/${encodeURIComponent(employeeId)}/documents/${encodeURIComponent(documentId)}${inline}`;
  const headers = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });

  try {
    const upstream = await fetch(`${getApiBaseUrl()}${path}`, {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store", redirect: "manual"
    });
    const location = upstream.headers.get("location");
    if (upstream.status === 302 && location) return NextResponse.redirect(location, { status: 302, headers });
    if (!upstream.ok) {
      return new NextResponse("Không mở được tài liệu hồ sơ.", {
        status: upstream.status < 500 ? upstream.status : 502, headers
      });
    }
    for (const key of ["content-type", "content-disposition", "content-length"]) {
      const value = upstream.headers.get(key);
      if (value) headers.set(key, value);
    }
    return new NextResponse(upstream.body, { headers });
  } catch {
    return new NextResponse("Không kết nối được máy chủ.", { status: 502, headers });
  }
}
