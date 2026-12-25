import type { Metadata } from "next";
import localFont from "next/font/local";
import { DemoBanner } from "@/components/DemoBanner";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { MarketplaceProvider } from "@/context/MarketplaceContext";
import { PortalProvider } from "@/context/PortalContext";
import { DeliveryProvider } from "@/context/DeliveryContext";
import { SupportProvider } from "@/context/SupportContext";
import "./globals.css";

const display = localFont({
  src: "./fonts/bebas-neue-latin.woff2",
  weight: "400",
  display: "swap",
  variable: "--font-display",
});

const body = localFont({
  src: "./fonts/manrope-latin-variable.woff2",
  weight: "200 800",
  display: "swap",
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "Fight Gear Market",
  description:
    "Explore martial arts gear from Thailand-based suppliers. FGM is a preview marketplace built for direct shipping from Thailand to North America and beyond.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${body.variable} antialiased`}>
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <PortalProvider>
          <MarketplaceProvider>
            <DeliveryProvider>
              <SupportProvider>
                <div className="shell">
                  <DemoBanner />
                  <SiteHeader />
                  <main
                    id="main-content"
                    tabIndex={-1}
                    className="shell__content"
                  >
                    {children}
                  </main>
                  <SiteFooter />
                </div>
              </SupportProvider>
            </DeliveryProvider>
          </MarketplaceProvider>
        </PortalProvider>
      </body>
    </html>
  );
}
