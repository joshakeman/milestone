import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { SiteNav } from "@/components/site-nav";

export const metadata: Metadata = {
  title: "CAMPAIGN HQ",
  description: "A personal campaign command center.",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <div className="app-shell">
          <header className="masthead">
            <Link href="/" className="brand">
              <span className="brand-star">✦</span>
              <span>
                CAMPAIGN <b>HQ</b>
                <small>PERSONAL COMMAND CENTER</small>
              </span>
            </Link>
            <div className="masthead-meta">
              EST. 05 JAN 2026 <span>◆</span> TARGET 04 OCT 2026
            </div>
            <SiteNav variant="settings" />
          </header>
          <SiteNav variant="top" />
          <main id="main">{children}</main>
          <footer className="footer">
            <span>CAMPAIGN HQ / PRIVATE FIELD RECORD</span>
            <span>THE CAMPAIGN CONTINUES</span>
          </footer>
          <SiteNav variant="mobile" />
        </div>
      </body>
    </html>
  );
}
