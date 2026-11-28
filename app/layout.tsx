import type { ReactNode } from "react";
import "./style.css";

export const metadata = { title: "SewRelay", description: "Local owner workspace" };

export default function Layout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
