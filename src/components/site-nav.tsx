"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  ["/", "Today"],
  ["/check-in", "Check-In"],
  ["/training", "Training"],
  ["/objectives/weight", "Progress"],
  ["/log", "Log"],
] as const;
const SIGNED_OUT = ["/login", "/setup"];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href.startsWith("/objectives")) return pathname.startsWith("/objectives");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteNav({
  variant,
}: {
  variant: "top" | "mobile" | "settings";
}) {
  const pathname = usePathname();
  if (SIGNED_OUT.includes(pathname)) return null;
  if (variant === "settings")
    return (
      <Link
        href="/settings"
        className="masthead-settings"
        aria-current={pathname === "/settings" ? "page" : undefined}
      >
        Settings
      </Link>
    );
  const links =
    variant === "top" ? [...NAV, ["/settings", "Settings"] as const] : NAV;
  return (
    <nav
      className={variant === "top" ? "top-nav" : "mobile-nav"}
      aria-label={variant === "top" ? "Primary" : "Mobile primary"}
    >
      {links.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(pathname, href) ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
