import type { Pool, PoolClient } from "pg";

const publicErrors = new Set(["unauthorized","Order unavailable","Order revision changed","Current quotation revision required",
  "Fixture evidence changed","Recorded suggestion changed","Review unavailable","Review revision changed",
  "Invalid owner decision","Owner decision conflict","Raw evidence hash mismatch","Invalid decision supersession",
  "External AI confirmation required","Prepared input changed","Live extraction unavailable"]);
export class ExtractionReviewError extends Error {}

export function safeExtractionError(error: unknown) {
  if (error instanceof ExtractionReviewError) return error;
  if (error instanceof Error && publicErrors.has(error.message)) return new Error(error.message);
  return Object.assign(new Error("Extraction unavailable"),{code:"extraction_unavailable"});
}

export async function extractionTransaction<T>(pool:Pool, operation:(db:PoolClient) => Promise<T>) {
  const db = await pool.connect().catch(() => { throw safeExtractionError(undefined); });
  let discarded = false;
  try {
    await db.query("BEGIN");
    const result = await operation(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await db.query("ROLLBACK");
    } catch {
      discarded = true;
      db.release(true);
      throw safeExtractionError(undefined);
    }
    throw safeExtractionError(error);
  } finally {
    if (!discarded) db.release();
  }
}
