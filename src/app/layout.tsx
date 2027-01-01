import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { SiteNav } from "@/components/site-nav";
import { isDemoSession } from "@/lib/demo";
import { DemoProvider } from "@/components/demo-lock";

export const metadata: Metadata = {
  title: "Milestone",
  description:
    "Track daily check-ins, training and long-term goals toward one target date.",
};
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const demo = await isDemoSession();
  return (
    <html lang="en">
      <body>
        <div className="app-shell">
          <header className="masthead">
            <Link href="/" className="brand">
              <span className="brand-star">✦</span>
              <span>
                <b>MILESTONE</b>
                <small>GOALS, ONE DAY AT A TIME</small>
              </span>
            </Link>
            <SiteNav variant="settings" />
          </header>
          {demo && (
            <p className="demo-banner" role="note">
              <b>Demo</b> Sample data, read-only. Changes you try won&apos;t be
              saved.
            </p>
          )}
          <SiteNav variant="top" />
          <main id="main">
            <DemoProvider demo={demo}>{children}</DemoProvider>
          </main>
          <footer className="footer">
            <span>MILESTONE</span>
            <span>ONE DAY AT A TIME</span>
          </footer>
          <SiteNav variant="mobile" />
        </div>
      </body>
    </html>
  );
}
