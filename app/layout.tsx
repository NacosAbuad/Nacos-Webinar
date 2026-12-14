import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { event } from "@/lib/event";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", preload: false });

export const metadata: Metadata = {
  title: `${event.title} | ${event.organizer}`,
  description: event.summary,
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <header className="nav">
          <div className="wrap">
            <Link href="/" className="brand">
              <Image src="/logo.png" alt="" width={28} height={28} priority />
              {event.organizer}
            </Link>
          </div>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
