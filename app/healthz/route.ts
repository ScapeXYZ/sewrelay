import { database } from "../../server/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "cache-control": "no-store" };
  try {
    const readinessQuery = {
      text: `SELECT
        has_table_privilege(to_regclass('sewrelay.orders'), 'SELECT')
        AND has_table_privilege(to_regclass('sewrelay.quote_revisions'), 'SELECT')
        AND has_table_privilege(to_regclass('sewrelay.judge_account'), 'SELECT')
        AND has_table_privilege(to_regclass('sewrelay.judge_examples'), 'SELECT')
        AND has_table_privilege(to_regclass('sewrelay.judge_sessions'), 'SELECT')
        AND has_function_privilege(to_regprocedure('sewrelay.take_judge_slot(text)'), 'EXECUTE')
        AS ready`,
      query_timeout: 3000,
    };
    const { rows: [row] } = await database().query<{ ready: boolean }>(readinessQuery);
    if (row?.ready === true) return Response.json({ status: "ok" }, { headers });
  } catch {
    // Keep database errors and deployment details out of the public response.
  }
  return Response.json({ status: "unavailable" }, { status: 503, headers });
}