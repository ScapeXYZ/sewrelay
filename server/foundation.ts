import type { Pool } from "pg";
import { createSessionToken, sessionHash, validPasswordInput, verifyPassword } from "./credentials.ts";

type Database = Pick<Pool, "query">;
const states = new Set([
  "intake", "sourcing", "proposed_plan", "awaiting_approval", "settlement_pending",
  "settlement_confirmed", "supplier_acceptance", "failed", "reconciliation",
]);

// Server-owned phase configuration. This increment has no execution capability.
export const financialExecutionEnabled = false;

const sessionDays = 1;
const dummySalt = Buffer.alloc(16);
const dummyHash = Buffer.alloc(64);
export async function authenticate(db: Database, email: unknown, password: unknown): Promise<string | null> {
  if (typeof email !== "string" || email.length > 254 || !validPasswordInput(password)) return null;
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(normalized)) return null;
  const { rows: [owner] } = await db.query<{ id: string; password_salt: Buffer; password_hash: Buffer }>(
    "SELECT id, password_salt, password_hash FROM sewrelay.owners WHERE email = $1", [normalized],
  );
  const valid = await verifyPassword(password, owner?.password_salt ?? dummySalt, owner?.password_hash ?? dummyHash);
  if (!valid || !owner) return null;
  const token = createSessionToken();
  await db.query(
    "INSERT INTO sewrelay.sessions (token_hash, owner_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 day')",
    [sessionHash(token), owner.id, sessionDays],
  );
  return token;
}

export async function currentOwner(db: Database, token: unknown) {
  const hash = sessionHash(token);
  if (!hash) return null;
  const { rows: [owner] } = await db.query<{ id: string }>(
    "SELECT owner_id AS id FROM sewrelay.sessions WHERE token_hash = $1 AND expires_at > now()", [hash],
  );
  return owner ?? null;
}

export async function logout(db: Database, token: unknown) {
  const hash = sessionHash(token);
  if (hash) await db.query("DELETE FROM sewrelay.sessions WHERE token_hash = $1", [hash]);
}

export async function requireOwner(db: Database, token: unknown) {
  const owner = await currentOwner(db, token);
  if (!owner) throw new Error("unauthorized");
  return owner;
}

export async function listOrders(db: Database, token: unknown) {
  const owner = await requireOwner(db, token);
  const { rows } = await db.query<{id: string; reference: string | null; revision: number; state: string; state_version: number}>(
    "SELECT id, reference, revision, state, state_version FROM sewrelay.orders WHERE owner_id = $1 ORDER BY reference NULLS LAST, id",
    [owner.id],
  );
  return rows;
}

function parseTransition(input: unknown) {
  if (typeof input !== "object" || input === null || Object.getPrototypeOf(input) !== Object.prototype) {
    throw new Error("invalid transition");
  }
  const properties = Object.getOwnPropertyDescriptors(input);
  const keys = ["orderId", "expectedVersion", "target", "idempotencyKey"];
  if (Reflect.ownKeys(properties).length !== keys.length ||
      keys.some((key) => !Object.hasOwn(properties, key) || !("value" in properties[key]!))) {
    throw new Error("invalid transition");
  }
  const orderId: unknown = properties.orderId!.value;
  const expectedVersion: unknown = properties.expectedVersion!.value;
  const target: unknown = properties.target!.value;
  const idempotencyKey: unknown = properties.idempotencyKey!.value;
  if (typeof orderId !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(orderId) ||
      typeof expectedVersion !== "number" || !Number.isInteger(expectedVersion) ||
      expectedVersion < 0 || expectedVersion > 2147483646 ||
      typeof target !== "string" || !states.has(target) ||
      typeof idempotencyKey !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(idempotencyKey)) {
    throw new Error("invalid transition");
  }
  return { orderId, expectedVersion, target, idempotencyKey };
}

export async function transitionForSession(db: Database, token: unknown, input: unknown) {
  const owner = await requireOwner(db, token);
  const request = parseTransition(input);
  if (!financialExecutionEnabled && ["settlement_pending", "settlement_confirmed"].includes(request.target)) {
    throw new Error("financial states disabled");
  }
  const { rows: [event] } = await db.query<{ id: string; next_state: string; state_version: number }>(
    "SELECT id, next_state, state_version FROM sewrelay.transition_order($1,$2,$3,$4,$5)",
    [owner.id, request.orderId, request.expectedVersion, request.target, request.idempotencyKey],
  );
  return event;
}
