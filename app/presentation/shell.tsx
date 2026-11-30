import type { ReactNode } from "react";
import { brand } from "../brand";
import styles from "./presentation.module.css";

const navigation = [
  { href: "/", label: "Home" },
  { href: "/evidence", label: "Evidence" },
  { href: "/agent", label: "Agent" },
  { href: "/orders", label: "Owner workspace" },
];

export function PublicShell({ page, children }: { page: string; children: ReactNode }) {
  return <>
    <a className={styles.skip} href="#public-content">Skip to content</a>
    <header className={styles.header}>
      <div className={`frame ${styles.headerInner}`}>
        <a className={styles.brand} href="/">{brand.name}<span aria-hidden="true">.</span></a>
        <nav aria-label="Public navigation" className={styles.nav}>
          {navigation.map(({ href, label }) => <a key={href} href={href} aria-current={href === page ? "page" : undefined}>{label}</a>)}
        </nav>
      </div>
    </header>
    <main className={`frame ${styles.main}`} id="public-content" tabIndex={-1}>{children}</main>
    <footer className={styles.footer}>
      <div className={`frame ${styles.footerInner}`}>
        <span>{brand.name} · Pilot stage</span>
        <a href={brand.repository}>GitHub repository</a>
      </div>
    </footer>
  </>;
}
