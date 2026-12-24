import "server-only";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export async function profileData<T>(path: string) {
  try {
    const token = await getSessionAccessToken();
    if (!token) return { error: "Phiên đăng nhập đã hết hạn." };
    const response = await fetch(getApiBaseUrl() + path, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (response.status === 403) return { denied: true, error: "Bạn chưa có quyền xem hoặc cần xác thực lại." };
    if (!response.ok) return { error: "Chưa tải được dữ liệu. Vui lòng thử lại." };
    return { data: (await response.json()) as T };
  } catch {
    return { error: "Không kết nối được máy chủ." };
  }
}
