import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "../ui/brand-mark";

export function AuthShell({ children, judge = false }: { children: ReactNode; judge?: boolean }) {
  return <main id={judge ? "judge-content" : undefined} className="auth-shell">
    <div className="auth-visual"><p>{judge ? "See how a sourcing decision takes shape." : "Made for the people who make things."}</p></div>
    <section className="auth-content">
      <div className="auth-links">
        <Link href="/" className="brand-lockup"><BrandMark />sewrelay.</Link>
        <Link href="/">Back to home</Link>
      </div>
      <div className="login-card">{children}</div>
    </section>
  </main>;
}