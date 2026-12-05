import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { currentOwner } from "../../server/foundation";
import { database } from "../../server/db";
import { logoutAction } from "../actions";
import { brand } from "../brand";
import { BrandMark } from "../ui/brand-mark";
import { Button } from "../ui/components";
import { WalletControl } from "./wallet-control";
import styles from "./workspace.module.css";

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
    <a className={styles.skip} href="#workspace-content">Skip to content</a>
    <header className={styles.header}><div className={`frame ${styles.headerInner}`}>
      <Link href="/orders" className={styles.brand}><BrandMark />{brand.name}</Link>
      <nav aria-label="Owner navigation" className={styles.nav}><Link href="/orders" className={styles.navControl}>Orders</Link>
        <details className={styles.account}><summary className={styles.navControl}>Account</summary>
          <form action={logoutAction}><Button tone="quiet" type="submit">Sign out</Button></form>
        </details>
        <WalletControl />
      </nav>
    </div></header>
    <main id="workspace-content" tabIndex={-1} className={`frame ${styles.main}`}>{children}</main>
  </>;
}
