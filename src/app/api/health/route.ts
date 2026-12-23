import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { env, getActiveDbLabel } from "@/lib/env";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      service: "AegisAccess IDS/IPS",
      database: getActiveDbLabel(),
      dbProvider: env.dbProvider,
      networkIdsMode: env.networkIdsMode,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { status: "error", error: (err as Error).message },
      { status: 500 }
    );
  }
}
