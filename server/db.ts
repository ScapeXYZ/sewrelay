import { Pool } from "pg";

let pool: Pool | undefined;
export function database() {
  if (!pool) {
    const connectionString = process.env.SEWRELAY_DATABASE_URL;
    if (!connectionString) throw new Error("SewRelay database is not configured");
    pool = new Pool({ connectionString, max: 5, connectionTimeoutMillis: 5000 });
  }
  return pool;
}
