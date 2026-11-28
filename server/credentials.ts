import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, options, (error, hash) => error ? reject(error) : resolve(hash));
  });
}

export function validPasswordInput(password: unknown): password is string {
  return typeof password === "string" && password.length > 0 && Buffer.byteLength(password) <= 256;
}

export async function hashPassword(password: string) {
  if (!validPasswordInput(password) || password.length < 12) {
    throw new Error("Password must contain at least 12 characters and no more than 256 bytes");
  }
  const salt = randomBytes(16);
  return { salt, hash: await derive(password, salt) };
}

export async function verifyPassword(password: string, salt: Buffer, expected: Buffer) {
  if (!validPasswordInput(password) || salt.length !== 16 || expected.length !== 64) return false;
  return timingSafeEqual(expected, await derive(password, salt));
}

export function createSessionToken() {
  return randomBytes(32).toString("base64url");
}

export function sessionHash(token: unknown): Buffer | null {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return createHash("sha256").update(token).digest();
}
