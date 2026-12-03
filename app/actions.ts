"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { database } from "../server/db";
import { authenticate, logout } from "../server/foundation";
import { authenticateJudge, judgeCookie, judgeSessionSeconds, logoutJudge } from "../server/judge";

export async function loginAction(form: FormData) {
  if (form.get("workspace")==="judge") {
    const result=await authenticateJudge(database(),form.get("email"),form.get("password"));
    if (result.status==="limited") redirect("/judge/login?limited=1");
    if (result.status!=="authenticated") redirect("/judge/login?invalid=1");
    (await cookies()).set(judgeCookie,result.token,{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:judgeSessionSeconds});
    redirect("/judge");
  }
  const token = await authenticate(database(), form.get("email"), form.get("password"));
  if (!token) redirect("/login?invalid=1");
  (await cookies()).set("sewrelay_session", token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 86400,
  });
  redirect("/orders");
}

export async function logoutAction(form:FormData) {
  const jar = await cookies();
  if (form.get("workspace")==="judge") {
    await logoutJudge(database(),jar.get(judgeCookie)?.value);
    jar.delete(judgeCookie);
    redirect("/judge/login");
  }
  await logout(database(), jar.get("sewrelay_session")?.value);
  jar.delete("sewrelay_session");
  redirect("/login");
}
