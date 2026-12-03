import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "../ui/brand-mark";
import { ButtonLink } from "../ui/components";
import styles from "./presentation.module.css";

export function PublicShell({ children, footer, startClassName }: { page: string; children: ReactNode; footer?: ReactNode; startClassName?: string | undefined }) {
  return <>
    <a className={styles.skip} href="#public-content">Skip to content</a>
    <header className={styles.header}>
      <div className={`frame ${styles.headerInner}`}>
        <Link className={styles.brand} href="/"><BrandMark />sewrelay.</Link>
        <nav aria-label="Public navigation" className={styles.nav}>
          <Link href="/login">Sign in</Link>
          {startClassName ? <Link className={startClassName} href="/login">Get started</Link> : <ButtonLink href="/login">Get started</ButtonLink>}
        </nav>
      </div>
    </header>
    <main className={`frame ${styles.main}`} id="public-content" tabIndex={-1}>{children}</main>
    {footer ?? <footer className={styles.footer}>
      <div className={`frame ${styles.footerInner}`}>
        <span>sewrelay.</span>
        <nav aria-label="Project links" className={styles.nav}>
          <Link href="/agent">Agent</Link><Link href="/evidence">Evidence</Link>
          <a href="https://github.com/ScapeXYZ/sewrelay">GitHub</a>
        </nav>
      </div>
    </footer>}
  </>;
}
