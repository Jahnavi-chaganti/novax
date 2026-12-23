import { NextResponse } from "next/server";
import { getCurrentSession } from "./session";

export type AuthUser = {
  id: string;
  email: string;
  role: string;
  status: string;
  isSyntheticTest: boolean;
  lastLoginAt: Date | null;
  lastLoginIp: string | null;
  studentProfile: {
    id: string;
    studentId: string;
    fullName: string;
    department: string;
    academicYear: string;
    phone: string | null;
    remoteAccessEnabled: boolean;
    allowedLabIdsJson: string;
    securityScore: number;
  } | null;
  adminProfile: {
    id: string;
    employeeId: string;
    fullName: string;
    title: string;
    department: string;
  } | null;
};

export async function requireAuth(allowedRoles?: Array<"STUDENT" | "ADMIN">) {
  const result = await getCurrentSession();
  if (!result.valid) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Authentication required", code: result.reason },
        { status: 401 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(result.user.role as "STUDENT" | "ADMIN")) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Forbidden: insufficient privileges", code: "INSUFFICIENT_ROLE" },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true as const,
    session: result.session,
    user: result.user as unknown as AuthUser,
  };
}

export function sanitizeUser(user: AuthUser) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    status: user.status,
    isSyntheticTest: user.isSyntheticTest,
    lastLoginAt: user.lastLoginAt,
    lastLoginIp: user.lastLoginIp,
    studentProfile: user.studentProfile,
    adminProfile: user.adminProfile,
  };
}
