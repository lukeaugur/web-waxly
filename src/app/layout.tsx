import type { Metadata } from "next";
import { PriceTickerBanner } from "@/components/PriceTickerBanner";
import { ThemeProvider } from "@/components/ThemeProvider";
import { VaultAuthGate } from "@/components/VaultAuthGate";
import "./globals.css";

export const metadata: Metadata = {
  title: "Waxly — Trading Card Collection & Portfolio",
  description: "Organize Magic: The Gathering and Sports card collections with portfolio tracking.",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("waxly-theme");if(t==="light"){document.documentElement.classList.remove("dark");document.documentElement.style.colorScheme="light";}else{document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased selection:bg-amber-400/30 selection:text-amber-900 dark:selection:text-amber-200">
        <ThemeProvider>
          <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-96 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.08),transparent_65%)]" />
          <div className="mx-auto max-w-6xl px-5 pt-4 sm:px-6">
            <PriceTickerBanner />
          </div>
          <VaultAuthGate />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
