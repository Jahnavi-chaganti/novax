import bcrypt from "bcryptjs";

// bcryptjs pure-JS implementation (cost 12) for cross-platform reliability.
// For high-throughput Linux/Docker production deployments, Argon2id is also documented.
const BCRYPT_SALT_ROUNDS = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_SALT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  if (!plain || !hash) return false;
  return bcrypt.compare(plain, hash);
}

export function hashRecoveryCode(code: string): Promise<string> {
  return bcrypt.hash(code.trim().toUpperCase(), 10);
}
