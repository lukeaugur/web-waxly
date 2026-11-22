import type { Metadata } from "next";
import { PriceTickerBanner } from "@/components/PriceTickerBanner";
import { VaultAuthGate } from "@/components/VaultAuthGate";
import "./globals.css";

export const metadata: Metadata = {
  title: "Waxly — Trading Card Collection & Portfolio",
  description: "Organize Magic: The Gathering and Sports card collections with portfolio tracking.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#09090b] text-zinc-100 antialiased selection:bg-amber-400/30 selection:text-amber-200">
        <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-96 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.08),transparent_65%)]" />
        <div className="mx-auto max-w-6xl px-5 pt-6 sm:px-6">
          <PriceTickerBanner />
        </div>
        <VaultAuthGate />
        {children}
      </body>
    </html>
  );
}
