import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Padosi — Neighbours share more",
  description: "Find, borrow, lend, and share resources with verified neighbours.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
