"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { database } from "../server/db";
import { authenticate, logout } from "../server/foundation";

export async function loginAction(form: FormData) {
  const token = await authenticate(database(), form.get("email"), form.get("password"));
  if (!token) redirect("/login?invalid=1");
  (await cookies()).set("sewrelay_session", token, {
    httpOnly: true,
    secure: process.env.SEWRELAY_LOCAL_HTTP !== "1",
    sameSite: "lax",
    path: "/",
    maxAge: 86400,
  });
  redirect("/");
}

export async function logoutAction() {
  const jar = await cookies();
  await logout(database(), jar.get("sewrelay_session")?.value);
  jar.delete("sewrelay_session");
  redirect("/login");
}
