"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { database } from "../../server/db";
import { mutateSourcingForSession, SourcingRejection } from "../../server/sourcing";
import { ValidationError } from "../../src/validation";
import { saveRecipientForSession } from "../../server/recipients";

export async function sourcingAction(_: { error: string }, form: FormData): Promise<{ error: string }> {
  let saved;
  try {
    const token = (await cookies()).get("sewrelay_session")?.value;
    saved = await mutateSourcingForSession(database(),token,form);
  } catch (error) {
    if (error instanceof Error && error.message === "unauthorized") redirect("/login");
    if (error instanceof SourcingRejection || error instanceof ValidationError) return { error: error.message };
    if (error instanceof Error && "code" in error && error.code === "23505") {
      return { error: "A competing request already recorded this decision. Reload the current sourcing record." };
    }
    return { error: "The sourcing change could not be saved. Reload the order before retrying." };
  }
  redirect("/orders/" + saved.orderId + "/sourcing?saved=" + saved.command);
}

export async function saveRecipientAction(_: { error: string }, form: FormData): Promise<{ error: string }> {
  let id;
  try {
    const token = (await cookies()).get("sewrelay_session")?.value;
    id = await saveRecipientForSession(database(),token,form);
  } catch (error) {
    if (error instanceof Error && error.message === "unauthorized") redirect("/login");
    if (error instanceof ValidationError) return { error: error.message };
    return { error: "Recipient revision could not be saved. Reload before retrying." };
  }
  redirect("/orders/" + id + "/sourcing?saved=recipient");
}
