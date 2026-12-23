import { NextResponse } from "next/server";

/**
 * Validates Origin/Referer for state-changing requests to mitigate CSRF.
 * Allows same-origin requests and server-to-server local requests without an Origin header.
 */
export function verifyCsrfOrigin(request: Request): { ok: true } | { ok: false; response: NextResponse } {
  const method = request.method.toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) {
    return { ok: true };
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    // Non-browser API clients (curl/vitest) do not send Origin; cookie SameSite=Lax protects browsers.
    return { ok: true };
  }

  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  try {
    const originHost = new URL(origin).host;
    if (host && originHost === host) {
      return { ok: true };
    }
    const configured = process.env.NEXT_PUBLIC_APP_URL;
    if (configured && new URL(configured).host === originHost) {
      return { ok: true };
    }
  } catch {
    // Fall through to reject
  }

  return {
    ok: false,
    response: NextResponse.json({ error: "CSRF origin validation failed" }, { status: 403 }),
  };
}
