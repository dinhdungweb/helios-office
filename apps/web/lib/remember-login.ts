// "Ghi nhớ đăng nhập" (AU-26). Ticked, the web signs in with a Keycloak offline session, which lasts
// 30 days from its last use, and keeps the cookies as long. Unticked, the cookies go when the
// browser closes and the session ends after Keycloak's idle limit.

export const REMEMBER_COOKIE = "helios_remember";
const REMEMBER_SECONDS = 30 * 24 * 60 * 60;

type TokenTimes = { expires_in?: number; refresh_expires_in?: number };

// Undefined ages make cookies that end with the browser. Keycloak answers refresh_expires_in 0 for
// offline tokens, meaning no fixed end.
export function sessionCookieMaxAges(tokens: TokenTimes, remember: boolean): { access?: number; refresh?: number } {
  if (!remember) return {};
  return { access: tokens.expires_in ?? 60 * 60, refresh: tokens.refresh_expires_in || REMEMBER_SECONDS };
}

export function isOfflineToken(token: string | undefined) {
  try {
    const payload = (token ?? "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return (JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "="))) as { typ?: unknown }).typ === "Offline";
  } catch {
    return false;
  }
}
