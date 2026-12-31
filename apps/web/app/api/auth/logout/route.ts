import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getKeycloakLogoutUrl, getWebAuthConfig } from "@/lib/auth-config";
import { endKeycloakSession } from "@/lib/auth-account-check";
import { AUTH_COOKIE_NAMES, clearSessionCookies } from "@/lib/auth-session";
import { localLogoutPair } from "@/lib/local-logout";
import { isOfflineToken } from "@/lib/remember-login";
import { buildRequestUrl, getRequestOrigin } from "@/lib/request-origin";

export const runtime = "nodejs";

async function buildLogoutResponse(request: NextRequest) {
  const config = getWebAuthConfig(getRequestOrigin(request));
  const idToken = request.cookies.get(AUTH_COOKIE_NAMES.idToken)?.value;
  const refreshToken = request.cookies.get(AUTH_COOKIE_NAMES.refreshToken)?.value;

  // Keycloak's logout page only ends normal sessions; a remembered one is ended with its token.
  if (isOfflineToken(refreshToken) && (await endKeycloakSession(config, refreshToken))) {
    return localLogoutResponse(request);
  }

  const logoutUrl = getKeycloakLogoutUrl(config);

  logoutUrl.searchParams.set("client_id", config.clientId);
  // A separate local QA server may use a port absent from the realm's redirect list.
  // End this login at the provider before returning to the same local application.
  if (localLogoutPair(config.issuer, config.postLogoutRedirectUri)) {
    if (await endKeycloakSession(config, refreshToken)) return localLogoutResponse(request);
    // If the back-channel is unavailable, keep the provider's own logout page.
    // No unregistered local redirect is sent to Keycloak.
  } else {
    logoutUrl.searchParams.set("post_logout_redirect_uri", config.postLogoutRedirectUri);
  }

  if (idToken) {
    logoutUrl.searchParams.set("id_token_hint", idToken);
  }

  const response = NextResponse.redirect(logoutUrl, 303);
  clearSessionCookies(response);

  return response;
}

function localLogoutResponse(request: NextRequest) {
  const response = NextResponse.redirect(buildRequestUrl(request, "/login"), 303);
  clearSessionCookies(response);

  return response;
}

export async function GET(request: NextRequest) {
  // The Keycloak session is already gone (signed out from another device or by an admin): only
  // the cookies are left to clear, and the login page says why.
  const reason = request.nextUrl.searchParams.get("reason");

  // Idle sign-out (AU-19): end the Keycloak session server-side, then say why on the login page.
  if (reason === "idle") {
    try {
      await endKeycloakSession(getWebAuthConfig(getRequestOrigin(request)), request.cookies.get(AUTH_COOKIE_NAMES.refreshToken)?.value);
    } catch {
      // Misconfigured auth: the cookies below are still cleared.
    }
    const response = NextResponse.redirect(buildRequestUrl(request, "/login?error=idle"), 303);
    clearSessionCookies(response);
    return response;
  }

  if (reason === "session_revoked") {
    const response = NextResponse.redirect(buildRequestUrl(request, "/login?error=session_revoked"), 303);
    clearSessionCookies(response);
    return response;
  }

  try {
    return await buildLogoutResponse(request);
  } catch {
    return localLogoutResponse(request);
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
