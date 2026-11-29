import type { ReactNode } from "react";
import localFont from "next/font/local";
import { brand } from "./brand";
import "./style.css";

const humanist = localFont({ src: "./fonts/source-sans-3.woff2", weight: "200 900", variable: "--font-humanist", display: "swap" });
export const metadata = { title: brand.name, description: brand.description };

export default function Layout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en-NG" className={humanist.variable}><body>{children}</body></html>;
}
