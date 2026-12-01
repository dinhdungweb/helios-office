import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export type UpcomingEmployeeEvents = {
  today: string;
  events: Array<{
    employeeId: string;
    name: string;
    type: "birthday" | "work_anniversary";
    date: string;
  }>;
};

export async function getUpcomingEmployeeEvents(): Promise<UpcomingEmployeeEvents | null> {
  const token = await getSessionAccessToken();
  if (!token) return null;

  try {
    const response = await fetch(`${getApiBaseUrl()}/employees/upcoming-events`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store"
    });
    return response.ok ? await response.json() as UpcomingEmployeeEvents : null;
  } catch {
    return null;
  }
}
