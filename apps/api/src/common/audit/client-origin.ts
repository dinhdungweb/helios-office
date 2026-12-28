import { timingSafeEqual } from "node:crypto";

type OriginRequest = { ip?: string; ips?: string[]; headers: Record<string, string | string[] | undefined> };

// Server-rendered pages and server actions call the API from the web server, so the socket and the
// user agent are the web server's. It forwards the browser's own; believed only with WEB_SERVICE_TOKEN.
export function clientOrigin(request: OriginRequest, serviceToken = process.env.WEB_SERVICE_TOKEN?.trim()) {
  const header = (name: string) => {
    const value = request.headers[name];
    return typeof value === "string" && value ? value : null;
  };
  const supplied = Buffer.from(header("x-helios-web-token") ?? "");
  const expected = Buffer.from(serviceToken ?? "");
  const trusted = expected.length > 0 && supplied.length === expected.length && timingSafeEqual(supplied, expected);
  const forwardedIp = trusted ? header("x-helios-client-ip") : null;
  const forwardedAgent = trusted ? decode(header("x-helios-client-agent")) : null;

  return {
    ipAddress: forwardedIp?.slice(0, 64) ?? request.ips?.[0] ?? request.ip ?? null,
    userAgent: (forwardedAgent ?? header("user-agent"))?.slice(0, 300) ?? null
  };
}

function decode(value: string | null) {
  try {
    return value && decodeURIComponent(value);
  } catch {
    return null;
  }
}
