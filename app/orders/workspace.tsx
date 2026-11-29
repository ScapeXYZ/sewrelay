import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { currentOwner } from "../../server/foundation";
import { database } from "../../server/db";
import { logoutAction } from "../actions";

export async function ownerSession() {
  const token = (await cookies()).get("sewrelay_session")?.value;
  if (!token || !await currentOwner(database(), token)) redirect("/login");
  return token;
}

export function stateLabel(state: string) {
  if (state === "awaiting_approval") return "Awaiting sourcing confirmation";
  const words = state.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function Workspace({ children }: { children: ReactNode }) {
  return <>
    <header className="topbar"><div className="frame topbar-inner">
      <Link href="/" className="brand">SewRelay<span>.</span></Link>
      <form action={logoutAction}><button className="quiet" type="submit">Sign out</button></form>
    </div></header>
    <main className="frame workspace">{children}</main>
  </>;
}
