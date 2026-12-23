import { NextResponse } from "next/server";
import { requireAuth, sanitizeUser } from "@/lib/security/rbac";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  return NextResponse.json({
    user: sanitizeUser(auth.user),
    sessionId: auth.session.id,
    expiresAt: auth.session.expiresAt,
  });
}
