import { Pool } from "pg";
import { hashPassword } from "../server/credentials.ts";

const url = new URL(process.env.SEWRELAY_SEED_DATABASE_URL ?? "");
const email = process.env.SEWRELAY_OWNER_EMAIL?.trim().toLowerCase();
const password = process.env.SEWRELAY_OWNER_PASSWORD;
if (!["127.0.0.1", "localhost"].includes(url.hostname) ||
    !email || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email) || !password) {
  throw new Error("Local owner provisioning requires a loopback migration URL, email and password");
}
const db = new Pool({ connectionString: url.toString() });
try {
  const { salt, hash } = await hashPassword(password);
  await db.query("INSERT INTO sewrelay.owners (email, password_salt, password_hash) VALUES ($1,$2,$3)",
    [email, salt, hash]);
  console.log("Local owner provisioned");
} catch {
  console.error("Owner provisioning failed");
  process.exitCode = 1;
} finally {
  await db.end();
}
