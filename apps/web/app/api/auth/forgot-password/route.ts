import type { NextRequest } from "next/server";
import { forgotPasswordAction } from "@/lib/password-actions";
import { getRequestOrigin } from "@/lib/request-origin";

// AU-14: the address stays valid even for a tab opened before a new Next build.
// Preserve the existing validation, audit headers, throttling and generic reply.
export async function POST(request: NextRequest) {
  const headers = { "Cache-Control": "private, no-store" };
  if (request.headers.get("origin") !== getRequestOrigin(request)) {
    return new Response(null, { status: 403, headers });
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return new Response(null, { status: 415, headers });
  }

  // Browser fetch sends the byte length for this small JSON string.
  const length = Number(request.headers.get("content-length"));
  if (!length || length > 4096) return new Response(null, { status: 413, headers });

  const body = await request.json().catch(() => null);
  if (typeof body?.login !== "string") return new Response(null, { status: 400, headers });

  const form = new FormData();
  form.set("login", body.login);
  const state = await forgotPasswordAction({ ok: false }, form);
  return Response.json(state, { headers });
}
