import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lost & Found Detective",
  description: "AI agents that reunite students with their lost belongings.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        <header className="header">
          <div className="header-in">
            <Link href="/" className="logo">🕵️ Lost &amp; Found <span>Detective</span></Link>
            <nav className="nav" aria-label="Main">
              <Link href="/report/lost">I lost something</Link>
              <Link href="/report/found">I found something</Link>
              <Link href="/board">Board</Link>
              <Link href="/control-room">Agent Control Room</Link>
            </nav>
          </div>
        </header>
        <main id="main" tabIndex={-1}>{children}</main>
        <footer className="footer">Lost &amp; Found Detective · five AI agents working for your campus</footer>
      </body>
    </html>
  );
}
