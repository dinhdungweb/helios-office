import "server-only";
import { getApiBaseUrl } from "./api-base";
import { getSessionAccessToken } from "./auth-session";

export async function fetchPlanning<T>(path: "plans" | "registrations" | "templates", params: URLSearchParams): Promise<{ data: T; error?: never } | { error: string; data?: never }> {
  try {
    const token = await getSessionAccessToken();
    if (!token) return { error: "Phiên đăng nhập đã hết hạn." };
    const response = await fetch(`${getApiBaseUrl()}/shift-planning/${path}?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store"
    });
    if (response.status === 403) return { error: "Bạn không có quyền xem dữ liệu này." };
    if (!response.ok) return { error: "Chưa tải được dữ liệu. Vui lòng thử lại." };
    return { data: await response.json() as T };
  } catch {
    return { error: "Chưa kết nối được dữ liệu. Vui lòng thử lại." };
  }
}
