import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getWebAuthConfig } from "@/lib/auth-config";
import {
  AUTH_COOKIE_NAMES,
  clearSessionCookies,
  refreshSessionTokenSet,
  setSessionCookies
} from "@/lib/auth-session";
import { checkHeliosSession, endKeycloakSession, isRefusedAccount } from "@/lib/auth-account-check";
import { isOfflineToken } from "@/lib/remember-login";
import { buildRequestUrl, getRequestOrigin } from "@/lib/request-origin";

export const runtime = "nodejs";

function sanitizeRedirectTo(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/user";
  }

  return value;
}

function loginRedirect(request: NextRequest, redirectTo: string, error: string) {
  const url = buildRequestUrl(request, "/login");
  url.searchParams.set("redirectTo", redirectTo);
  url.searchParams.set("error", error);

  return NextResponse.redirect(url, 303);
}

export async function GET(request: NextRequest) {
  const redirectTo = sanitizeRedirectTo(request.nextUrl.searchParams.get("redirectTo"));
  const refreshToken = request.cookies.get(AUTH_COOKIE_NAMES.refreshToken)?.value;

  if (!refreshToken) {
    const response = loginRedirect(request, redirectTo, "session_expired");
    clearSessionCookies(response);

    return response;
  }

  try {
    const origin = getRequestOrigin(request);
    const config = getWebAuthConfig(origin);
    const tokenSet = await refreshSessionTokenSet(refreshToken, config.issuer);

    // An account unlinked or locked after login loses its session here, at the latest when the
    // access token next expires.
    const { account, autoLogout } = await checkHeliosSession(tokenSet.access_token);
    if (isRefusedAccount(account)) {
      await endKeycloakSession(config, tokenSet.refresh_token ?? refreshToken);
      const response = loginRedirect(request, redirectTo, account);
      clearSessionCookies(response);
      return response;
    }

    // Automatic sign-out was turned on after this session was remembered: remembered sessions
    // outlive the idle limit, so this one ends here.
    if (autoLogout && isOfflineToken(tokenSet.refresh_token ?? refreshToken)) {
      await endKeycloakSession(config, tokenSet.refresh_token ?? refreshToken);
      const response = loginRedirect(request, redirectTo, "session_expired");
      clearSessionCookies(response);
      return response;
    }

    const response = NextResponse.redirect(new URL(redirectTo, origin), 303);
    setSessionCookies(response, tokenSet, request.cookies.get(AUTH_COOKIE_NAMES.remember)?.value === "1");

    return response;
  } catch {
    const response = loginRedirect(request, redirectTo, "session_expired");
    clearSessionCookies(response);

    return response;
  }
}
