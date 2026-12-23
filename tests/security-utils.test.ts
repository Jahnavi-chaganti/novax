import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import { generateOpaqueToken, hashSessionToken } from "@/lib/security/session";
import { classifyIp } from "@/lib/security/ip-intel";
import { checkRateLimit, resetRateLimit } from "@/lib/security/rate-limit";
import { loginSchema, registerSchema, simulatorRunSchema } from "@/lib/security/validation";

describe("Security Utilities", () => {
  it("hashes and verifies passwords using bcrypt without storing plaintext", async () => {
    const plain = "StrongTest@123";
    const hash = await hashPassword(plain);
    expect(hash).not.toBe(plain);
    expect(hash.startsWith("$2")).toBe(true);
    expect(await verifyPassword(plain, hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("generates high-entropy session tokens and deterministic SHA-256 HMAC hashes", () => {
    const t1 = generateOpaqueToken();
    const t2 = generateOpaqueToken();
    expect(t1).not.toBe(t2);
    expect(t1.length).toBe(64);
    expect(hashSessionToken(t1)).toBe(hashSessionToken(t1));
    expect(hashSessionToken(t1)).not.toBe(t1);
  });

  it("classifies campus subnets vs simulated external threat IPs offline", () => {
    expect(classifyIp("10.14.22.108").isCampusSubnet).toBe(true);
    expect(classifyIp("185.220.101.42").reputation).toBe("TOR_EXIT");
    expect(classifyIp("203.0.113.77").isAnomalous).toBe(true);
  });

  it("enforces sliding-window rate limits", () => {
    const key = "vitest-rate-limit-key";
    resetRateLimit(key);
    expect(checkRateLimit(key, 3, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 3, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 3, 10_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 3, 10_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    resetRateLimit(key);
  });

  it("validates login, registration, and simulator payloads with Zod", () => {
    expect(loginSchema.safeParse({ email: "bad-email", password: "" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "student@institution.test", password: "abc" }).success).toBe(true);
    expect(
      registerSchema.safeParse({
        email: "new@institution.test",
        password: "weak",
        fullName: "A",
        studentId: "1",
        department: "CS",
        academicYear: "Year 1",
      }).success
    ).toBe(false);
    expect(
      simulatorRunSchema.safeParse({
        simulationType: "CREDENTIAL_MISUSE",
        simulatedIp: "185.220.101.42",
      }).success
    ).toBe(true);
  });
});
