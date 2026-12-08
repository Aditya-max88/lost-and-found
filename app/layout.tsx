import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { Nav } from "./nav";

export const metadata: Metadata = {
  title: "Lost & Found Detective",
  description: "AI agents that reunite students with their lost belongings.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">Skip to main content</a>
        <header className="header">
          <div className="header-in">
            <Link href="/" className="logo"><span aria-hidden="true">🕵️</span> Lost &amp; Found <span>Detective</span></Link>
            <Nav />
          </div>
        </header>
        <main id="main" tabIndex={-1}>{children}</main>
        <footer className="footer">Lost &amp; Found Detective · five AI agents working for your campus</footer>
      </body>
    </html>
  );
}
