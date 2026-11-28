"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { database } from "../../server/db";
import { confirmIntakeForSession, createOrderForSession, recordQuoteForSession,
  reviseOrderForSession, reviseQuoteForSession } from "../../server/intake";
import { ValidationError } from "../../src/validation";

type State = { error: string };

function formError(error: unknown): State {
  if (error instanceof ValidationError) return { error: error.message };
  if (error instanceof Error) {
    const code = "code" in error ? error.code : undefined;
    if (error.message === "unauthorized") redirect("/login");
    if (code === "P0002") return { error: "Order unavailable." };
    if (code === "40001") return { error: "The order changed. Reload it and review its current revision and status." };
    if (code === "23505" || error.message === "order identifier or request already in use") {
      return { error: "The identifier or request is already in use, or the supplier recipient conflicts with its saved reference." };
    }
    if (code === "55000") return { error: "Confirm a complete intake specification with a future delivery deadline while the order is in Intake." };
    if (code === "22023") return { error: "The quotation is invalid or has expired." };
  }
  return { error: "The record could not be saved. Reload and check the current record before trying again." };
}

async function sessionToken() {
  return (await cookies()).get("sewrelay_session")?.value;
}

export async function createOrderAction(_: State, form: FormData): Promise<State> {
  let id;
  try {
    id = await createOrderForSession(database(), await sessionToken(), form);
  } catch (error) {
    return formError(error);
  }
  redirect(`/orders/${id}?saved=order`);
}

export async function confirmIntakeAction(_: State, form: FormData): Promise<State> {
  let id;
  try {
    id = await confirmIntakeForSession(database(), await sessionToken(), form);
  } catch (error) {
    return formError(error);
  }
  redirect(`/orders/${id}?saved=intake`);
}

export async function recordQuoteAction(_: State, form: FormData): Promise<State> {
  let saved;
  try {
    saved = await recordQuoteForSession(database(), await sessionToken(), form);
  } catch (error) {
    return formError(error);
  }
  redirect(`/orders/${saved.orderId}?saved=quote`);
}

export async function reviseOrderAction(_: State, form: FormData): Promise<State> {
  let id;
  try {
    id = await reviseOrderForSession(database(), await sessionToken(), form);
  } catch (error) {
    return formError(error);
  }
  redirect(`/orders/${id}?saved=order-revision`);
}

export async function reviseQuoteAction(_: State, form: FormData): Promise<State> {
  let saved;
  try {
    saved = await reviseQuoteForSession(database(), await sessionToken(), form);
  } catch (error) {
    return formError(error);
  }
  redirect(`/orders/${saved.orderId}?saved=quote-revision`);
}
