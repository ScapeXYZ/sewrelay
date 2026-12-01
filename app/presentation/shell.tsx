import type { ReactNode } from "react";
import { brand } from "../brand";
import { ButtonLink } from "../ui/components";
import styles from "./presentation.module.css";

const navigation = [
  { href: "/", label: "Home" },
  { href: "/evidence", label: "Evidence" },
  { href: "/agent", label: "Agent" },
  { href: "/orders", label: "Owner workspace" },
];

export function PublicShell({ page, children }: { page: string; children: ReactNode }) {
  const landing = page === "/";
  return <>
    <a className={styles.skip} href="#public-content">Skip to content</a>
    <header className={landing ? styles.landingHeader : styles.header}>
      <div className={`frame ${styles.headerInner}`}>
        <a className={styles.brand} href="/">{brand.name}<span aria-hidden="true">.</span></a>
        <nav aria-label="Public navigation" className={styles.nav}>
          {navigation.map(({ href, label }) => landing && href === "/orders"
            ? <ButtonLink key={href} href={href} native>{label}</ButtonLink>
            : <a key={href} href={href} aria-current={href === page ? "page" : undefined}>{label}</a>)}
        </nav>
      </div>
    </header>
    <main className={`frame ${styles.main} ${landing ? styles.landingMain : ""}`} id="public-content" tabIndex={-1}>{children}</main>
    <footer className={landing ? styles.landingFooter : styles.footer}>
      <div className={`frame ${styles.footerInner}`}>
        <span>{brand.name} · Pilot stage</span>
        <a href={brand.repository}>GitHub repository</a>
      </div>
    </footer>
  </>;
}
