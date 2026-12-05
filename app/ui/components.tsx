import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import styles from "./components.module.css";

type Tone = "primary" | "quiet";

export function Button({ tone = "primary", ...props }: ComponentProps<"button"> & { tone?: Tone }) {
  return <button {...props} className={styles.button + (tone === "quiet" ? " " + styles.quiet : "")} />;
}

export function ButtonLink({ href, children, tone = "primary", native = false }: { href: string; children: ReactNode; tone?: Tone; native?: boolean }) {
  const className = styles.button + (tone === "quiet" ? " " + styles.quiet : "");
  if (native) return <a href={href} className={className}>{children}</a>;
  return <Link href={href} className={className}>{children}</Link>;
}

export function Field({ label, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return <label className={styles.field}>{label}<input {...props} /></label>;
}

export function Chip({ children, warning = false }: { children: ReactNode; warning?: boolean }) {
  return <span className={styles.chip + (warning ? " " + styles.warning : "")}>{children}</span>;
}

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section {...props} className={styles.card + (className ? " " + className : "")} />;
}

export function Table({ children, label }: { children: ReactNode; label: string }) {
  return <div className={styles.tableScroll}><table aria-label={label} className={styles.table}>{children}</table></div>;
}

export function Banner({ children }: { children: ReactNode }) {
  return <p className={styles.banner}>{children}</p>;
}

export function Stepper({ steps, current }: { steps: string[]; current: string | null }) {
  return <ol className={styles.stepper} aria-label="Sourcing steps">
    {steps.map(step => <li key={step} aria-current={current === step ? "step" : undefined}>{step}</li>)}
  </ol>;
}

export function Receipt({ children, label }: { children: ReactNode; label: string }) {
  return <article className={styles.receipt} aria-label={label}>{children}</article>;
}
