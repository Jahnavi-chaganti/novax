import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";

export async function GET() {
  const history = await prisma.attackSimulation.findMany({
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  return NextResponse.json({
    history: history.map((h) => ({
      ...h,
      triggeredRules: safeJsonParse(h.triggeredRulesJson, []),
      details: safeJsonParse(h.detailsJson, null),
    })),
  });
}
