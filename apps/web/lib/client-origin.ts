import { headers } from "next/headers";
import { getServerEnv } from "@/lib/server-env";

// The API only sees this web server. Audit entries should carry the browser's IP and user agent, so
// they are forwarded with the service token that lets the API believe them.
export async function clientOriginHeaders(): Promise<Record<string, string>> {
  const token = getServerEnv("WEB_SERVICE_TOKEN");
  if (!token) return {};

  const incoming = await headers();
  const ip = incoming.get("x-real-ip")?.trim() || incoming.get("x-forwarded-for")?.split(",")[0]?.trim();
  const agent = incoming.get("user-agent");

  return {
    "x-helios-web-token": token,
    ...(ip ? { "x-helios-client-ip": ip.slice(0, 64) } : {}),
    ...(agent ? { "x-helios-client-agent": encodeURIComponent(agent.slice(0, 300)) } : {})
  };
}
