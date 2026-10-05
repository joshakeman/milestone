import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "CAMPAIGN HQ",
  description: "A personal campaign command center.",
};
const nav = [
  ["/", "HQ"],
  ["/check-in", "Check-In"],
  ["/training", "Training"],
  ["/objectives/weight", "Objectives"],
  ["/log", "Log"],
];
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
            <Link href="/settings" className="masthead-settings">
              Settings
            </Link>
          </header>
          <nav className="top-nav" aria-label="Primary">
            {nav.map(([href, label]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
            <Link href="/settings">Settings</Link>
          </nav>
          <main id="main">{children}</main>
          <footer className="footer">
            <span>CAMPAIGN HQ / PRIVATE FIELD RECORD</span>
            <span>THE CAMPAIGN CONTINUES</span>
          </footer>
          <nav className="mobile-nav" aria-label="Mobile primary">
            {nav.map(([href, label]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </body>
    </html>
  );
}
