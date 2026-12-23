import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AegisAccess — Secure Remote Access (IDS/IPS)",
  description:
    "Institutional secure remote-access framework featuring authentication, RBAC, real-time Intrusion Detection & Prevention (IDS/IPS), encrypted-traffic metadata analysis, and isolated attack simulation.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#070709] text-zinc-100 antialiased">
        {children}
      </body>
    </html>
  );
}
