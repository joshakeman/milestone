"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/objectives/weight", "Weight"],
  ["/objectives/strength", "Strength"],
  ["/objectives/running", "Running"],
  ["/objectives/long-term", "Long-term"],
  ["/objectives/streaks", "Streaks"],
  ["/objectives/ratings", "Ratings"],
  ["/objectives/photos", "Photos"],
] as const;

export function ObjectiveNav() {
  const pathname = usePathname();
  return (
    <nav className="tabs" aria-label="Objectives">
      {TABS.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
