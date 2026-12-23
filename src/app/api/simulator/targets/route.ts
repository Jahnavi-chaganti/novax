import { NextResponse } from "next/server";
import prisma from "@/lib/db";

/**
 * Returns ONLY synthetic test accounts and lab metadata for the isolated Attack Simulator.
 * Never returns real passwords, hashes, or non-synthetic accounts.
 */
export async function GET() {
  const [testAccounts, labs] = await Promise.all([
    prisma.user.findMany({
      where: { role: "STUDENT", isSyntheticTest: true },
      select: {
        id: true,
        email: true,
        status: true,
        lastLoginIp: true,
        studentProfile: {
          select: {
            studentId: true,
            fullName: true,
            department: true,
            remoteAccessEnabled: true,
          },
        },
      },
      orderBy: { email: "asc" },
    }),
    prisma.labResource.findMany({
      select: {
        id: true,
        code: true,
        name: true,
        accessLevel: true,
        status: true,
      },
      orderBy: { code: "asc" },
    }),
  ]);

  return NextResponse.json({ testAccounts, labs });
}
