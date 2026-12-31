import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  getKeycloakTokenUrl,
  getWebAuthConfig,
  type WebAuthConfig
} from "@/lib/auth-config";
import {
  clearTransientAuthCookies,
  setSessionCookies,
  type KeycloakTokenSet
} from "@/lib/auth-session";
import { checkHeliosSession, endKeycloakSession, isRefusedAccount } from "@/lib/auth-account-check";
import { recordLoginEvent } from "@/lib/login-events";
import { isOfflineToken } from "@/lib/remember-login";
import { buildRequestUrl, getRequestOrigin } from "@/lib/request-origin";

export const runtime = "nodejs";

function sanitizeRedirectTo(value: FormDataEntryValue | string | null) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return "/user";
  }

  return value;
}

function buildLoginPageUrl(request: NextRequest, redirectTo: string, error?: string, remember = true) {
  const url = buildRequestUrl(request, "/login");

  if (redirectTo !== "/user") {
    url.searchParams.set("redirectTo", redirectTo);
  }

  if (error) {
    url.searchParams.set("error", error);
  }

  // The box starts ticked; keep it unticked for the next try.
  if (!remember) {
    url.searchParams.set("remember", "0");
  }

  return url;
}

function loginErrorResponse(request: NextRequest, redirectTo: string, error: string, remember = true) {
  return NextResponse.redirect(buildLoginPageUrl(request, redirectTo, error, remember), 303);
}

async function exchangePasswordForToken(config: WebAuthConfig, username: string, password: string, offline = false) {
  const body = new URLSearchParams({
    grant_type: "password",
    client_id: config.clientId,
    username,
    password,
    scope: offline ? "openid email profile offline_access" : "openid email profile"
  });

  if (config.clientSecret) {
    body.set("client_secret", config.clientSecret);
  }

  const response = await fetch(getKeycloakTokenUrl(config), {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body,
    cache: "no-store"
  });

  if (!response.ok) {
    if (response.status === 400 || response.status === 401) {
      // Keycloak checks the password before required actions: this answer means the password was
      // right but is temporary (UPDATE_PASSWORD), so the person has to replace it first.
      const error = (await response.json().catch(() => ({}))) as { error_description?: string };
      throw new Error(error.error_description === "Account is not fully set up" ? "password_update_required" : "invalid_credentials");
    }

    throw new Error(`Password grant returned ${response.status}`);
  }

  return response.json() as Promise<KeycloakTokenSet>;
}

// Swaps the new session for a 30-day one. When Keycloak will not give one, the normal session
// stays: the person is still signed in, only for a shorter time.
async function rememberSession(config: WebAuthConfig, username: string, password: string, current: KeycloakTokenSet) {
  const remembered = await exchangePasswordForToken(config, username, password, true).catch(() => null);
  if (!remembered?.access_token || !isOfflineToken(remembered.refresh_token)) {
    if (remembered) await endKeycloakSession(config, remembered.refresh_token);
    return current;
  }

  await endKeycloakSession(config, current.refresh_token);
  return remembered;
}

async function buildLoginResponse(request: NextRequest, formData: FormData) {
  const redirectTo = sanitizeRedirectTo(formData.get("redirectTo"));
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const remember = formData.has("remember");

  if (!username || !password) {
    return loginErrorResponse(request, redirectTo, "missing_credentials", remember);
  }

  const origin = getRequestOrigin(request);
  const config = getWebAuthConfig(origin);
  let tokenSet = await exchangePasswordForToken(config, username, password);

  if (!tokenSet.access_token) {
    return loginErrorResponse(request, redirectTo, "token", remember);
  }

  const { account, autoLogout } = await checkHeliosSession(tokenSet.access_token);
  if (isRefusedAccount(account)) {
    await recordLoginEvent(request, { username, outcome: account, accessToken: tokenSet.access_token });
    await endKeycloakSession(config, tokenSet.refresh_token);
    return loginErrorResponse(request, redirectTo, account, remember);
  }

  if (remember && autoLogout === false) {
    tokenSet = await rememberSession(config, username, password, tokenSet);
  }

  await recordLoginEvent(request, { username, outcome: "success", accessToken: tokenSet.access_token });
  const response = NextResponse.redirect(new URL(redirectTo, origin), 303);
  setSessionCookies(response, tokenSet, remember);
  clearTransientAuthCookies(response);

  return response;
}

function authConfigErrorResponse(request: NextRequest, redirectTo = "/user") {
  return loginErrorResponse(request, redirectTo, "auth_config");
}

export async function GET(request: NextRequest) {
  const redirectTo = sanitizeRedirectTo(request.nextUrl.searchParams.get("redirectTo"));
  return NextResponse.redirect(buildLoginPageUrl(request, redirectTo), 303);
}

export async function POST(request: NextRequest) {
  let redirectTo = "/user";
  let username = "";
  let remember = true;

  try {
    const formData = await request.formData();
    redirectTo = sanitizeRedirectTo(formData.get("redirectTo"));
    username = String(formData.get("username") ?? "").trim();
    remember = formData.has("remember");
    return await buildLoginResponse(request, formData);
  } catch (error) {
    if (error instanceof Error && error.message === "invalid_credentials") {
      await recordLoginEvent(request, { username, outcome: "invalid_credentials" });
      return loginErrorResponse(request, redirectTo, "credentials", remember);
    }

    if (error instanceof Error && error.message === "password_update_required") {
      await recordLoginEvent(request, { username, outcome: "password_update_required" });
      const url = buildRequestUrl(request, "/login/change-password");
      url.searchParams.set("username", username);
      return NextResponse.redirect(url, 303);
    }

    if (error instanceof Error && error.message.includes("is not configured")) {
      return authConfigErrorResponse(request, redirectTo);
    }

    return loginErrorResponse(request, redirectTo, "provider", remember);
  }
}
