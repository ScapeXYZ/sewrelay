"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { database } from "../../server/db";
import { ExtractionReviewError, mutateExtractionForSession } from "../../server/extraction/owner-review";

export async function extractionAction(_: {error:string}, form:FormData):Promise<{error:string}> {
  let result;
  try {
    result = await mutateExtractionForSession(database(),(await cookies()).get("sewrelay_session")?.value,form);
  } catch (error) {
    if (error instanceof Error && error.message==="unauthorized") redirect("/login");
    if (error instanceof ExtractionReviewError) return {error:error.message};
    return {error:"The review change could not be saved. Reload the quotation. Request ID "+randomUUID()+"."};
  }
  const query = new URLSearchParams({quote:result.quoteId,saved:result.command});
  if (result.evidenceId) query.set("evidence",result.evidenceId);
  if (result.runId) query.set("run",result.runId);
  if (result.command.startsWith("consent-")) query.set("screen","consent");
  redirect("/orders/"+result.orderId+"/extraction?"+query);
}
