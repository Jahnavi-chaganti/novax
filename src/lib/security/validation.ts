import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid institutional email"),
  password: z.string().min(1, "Password is required").max(128),
});

export const registerSchema = z.object({
  email: z.string().trim().email("Valid email is required").max(120),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .regex(/[A-Z]/, "Password must contain an uppercase letter")
    .regex(/[a-z]/, "Password must contain a lowercase letter")
    .regex(/[0-9]/, "Password must contain a number"),
  fullName: z.string().trim().min(2, "Full name is required").max(80),
  studentId: z
    .string()
    .trim()
    .min(3, "Student ID is required")
    .max(30)
    .regex(/^[A-Za-z0-9-]+$/, "Student ID may only contain letters, numbers, and hyphens"),
  department: z.string().trim().min(2).max(60),
  academicYear: z.string().trim().min(2).max(30),
  phone: z.string().trim().max(24).optional(),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  department: z.string().trim().min(2).max(60).optional(),
  academicYear: z.string().trim().min(2).max(30).optional(),
  phone: z.string().trim().max(24).optional(),
  currentPassword: z.string().max(128).optional(),
  newPassword: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/)
    .regex(/[a-z]/)
    .regex(/[0-9]/)
    .optional(),
});

export const remoteAccessRequestSchema = z.object({
  labResourceId: z.string().min(1),
  purpose: z.string().trim().min(5, "Please describe your lab purpose").max(300),
  durationHours: z.number().int().min(1).max(12).default(2),
});

export const recoverAccountSchema = z.object({
  email: z.string().trim().email(),
  recoveryCode: z.string().trim().min(6).max(32),
});

export const blockIpSchema = z.object({
  ipAddress: z.string().trim().min(3).max(64),
  reason: z.string().trim().min(3).max(240),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("HIGH"),
  durationMinutes: z.number().int().min(1).max(10080).default(30),
});

export const alertUpdateSchema = z.object({
  status: z.enum(["OPEN", "ACKNOWLEDGED", "RESOLVED", "DISMISSED"]).optional(),
  isRead: z.boolean().optional(),
  createIncident: z.boolean().optional(),
});

export const incidentCreateSchema = z.object({
  alertId: z.string().optional(),
  title: z.string().trim().min(3).max(120),
  summary: z.string().trim().min(5).max(1000),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  sourceIp: z.string().trim().min(3).max(64),
  targetAccount: z.string().trim().max(120).optional(),
  riskScore: z.number().int().min(0).max(100).default(50),
});

export const incidentUpdateSchema = z.object({
  status: z.enum(["OPEN", "INVESTIGATING", "ACKNOWLEDGED", "RESOLVED"]).optional(),
  note: z.string().trim().min(1).max(600).optional(),
  resolutionSummary: z.string().trim().max(1000).optional(),
});

export const simulatorRunSchema = z.object({
  simulationType: z.enum([
    "CREDENTIAL_MISUSE",
    "BRUTE_FORCE",
    "MULTI_FAILED_LOGIN",
    "SUSPICIOUS_IP",
    "UNAUTHORIZED_ACCESS",
    "SQL_INJECTION",
    "SESSION_SECURITY",
  ]),
  targetAccount: z.string().trim().email().optional(),
  simulatedIp: z.string().trim().min(3).max(64).default("185.220.101.42"),
  attemptCount: z.number().int().min(1).max(15).default(6),
  intervalMs: z.number().int().min(0).max(1000).default(60),
  labResourceId: z.string().optional(),
  payload: z.string().max(300).optional(),
  sessionTestMode: z.enum(["INVALID", "EXPIRED", "REVOKED"]).optional(),
  userAgent: z.string().max(240).optional(),
});
