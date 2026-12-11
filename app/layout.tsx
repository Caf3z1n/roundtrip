import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Round Trip — Before you buy",
  description:
    "Check what comes back when you buy and immediately sell a Solana token.",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:3130",
  ),
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
