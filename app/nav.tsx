"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/report/lost", label: "I lost something" },
  { href: "/report/found", label: "I found something" },
  { href: "/board", label: "Board" },
  { href: "/control-room", label: "Control Room" },
];

/** Main navigation; marks the current page for screen readers and sighted users alike. */
export function Nav() {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
