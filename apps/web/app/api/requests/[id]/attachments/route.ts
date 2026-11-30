import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (request.headers.get("sec-fetch-site") !== "same-origin") {
    return Response.json({ message: "Yêu cầu khác nguồn." }, { status: 403 });
  }
  const token = await getSessionAccessToken();
  if (!token) return Response.json({ message: "Phiên đăng nhập đã hết hạn." }, { status: 401 });
  const upload = (await request.formData().catch(() => null))?.get("file");
  if (!(upload instanceof File) || !upload.size || upload.size > 10 * 1024 * 1024) {
    return Response.json({ message: "Hãy chọn file có dung lượng tối đa 10 MB." }, { status: 400 });
  }
  const body = new FormData();
  body.set("file", upload);
  const { id } = await params;
  try {
    const response = await fetch(`${getApiBaseUrl()}/requests/${encodeURIComponent(id)}/attachments`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body,
      cache: "no-store"
    });
    return Response.json(await response.json(), { status: response.status });
  } catch {
    return Response.json({ message: "Không tải lên được file. Hãy thử lại." }, { status: 502 });
  }
}
