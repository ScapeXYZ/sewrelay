import { brand } from "../brand";
import { BrandMark } from "../ui/brand-mark";
import { Button } from "../ui/components";
import { logoutAction } from "../actions";
import styles from "../presentation/presentation.module.css";

export function JudgeHeader({ signedIn = false }: { signedIn?: boolean }) {
  return <>
    <a href="#judge-content" className={styles.skip}>Skip to content</a>
    <header className={styles.header}>
      <div className={`frame ${styles.headerInner}`}>
        <a href="/" className={styles.brand}><BrandMark />{brand.name}</a>
        <nav aria-label="Judge navigation" className={styles.nav}>
          <a href="/">Home</a>
          <a href="/evidence">Public evidence</a>
          {signedIn && <form action={logoutAction}>
            <input type="hidden" name="workspace" value="judge" />
            <Button type="submit" tone="quiet">Sign out</Button>
          </form>}
        </nav>
      </div>
    </header>
  </>;
}
