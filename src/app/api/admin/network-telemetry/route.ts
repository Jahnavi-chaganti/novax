import { NextResponse } from "next/server";
import { getNetworkTelemetryStatus } from "@/lib/ids/network-adapter";
import { IDS_RULE_CATALOG } from "@/lib/ids/rules";
import { requireAuth } from "@/lib/security/rbac";

export async function GET() {
  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const telemetry = getNetworkTelemetryStatus();
  return NextResponse.json({
    ...telemetry,
    rules: IDS_RULE_CATALOG,
  });
}
