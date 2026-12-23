import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAuth } from "@/lib/security/rbac";
import { csvEscape, safeJsonParse } from "@/lib/utils";

export async function GET(request: Request) {
  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const format = (searchParams.get("format") || "csv").toLowerCase();

  const incidents = await prisma.incidentReport.findMany({
    orderBy: { createdAt: "desc" },
  });

  if (format === "json") {
    return new NextResponse(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          count: incidents.length,
          incidents: incidents.map((i) => ({
            ...i,
            notes: safeJsonParse(i.investigationNotes, []),
          })),
        },
        null,
        2
      ),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": 'attachment; filename="aegis-incident-reports.json"',
        },
      }
    );
  }

  const header = [
    "IncidentCode",
    "Title",
    "Severity",
    "Status",
    "RiskScore",
    "SourceIP",
    "TargetAccount",
    "Simulated",
    "CreatedAt",
    "ResolvedAt",
    "Summary",
    "ResolutionSummary",
  ].join(",");

  const rows = incidents.map((i) =>
    [
      csvEscape(i.incidentCode),
      csvEscape(i.title),
      csvEscape(i.severity),
      csvEscape(i.status),
      csvEscape(i.riskScore),
      csvEscape(i.sourceIp),
      csvEscape(i.targetAccount || ""),
      csvEscape(i.isSimulated),
      csvEscape(i.createdAt.toISOString()),
      csvEscape(i.resolvedAt?.toISOString() || ""),
      csvEscape(i.summary),
      csvEscape(i.resolutionSummary || ""),
    ].join(",")
  );

  return new NextResponse([header, ...rows].join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="aegis-incident-reports.csv"',
    },
  });
}
