/**
 * Project: Daily Brief - Online News Portal
 * Developed by: Fathima Ihsana
 * Year: 2026
 */

import "./globals.css";
import "@fortawesome/fontawesome-svg-core/styles.css";
import { config } from "@fortawesome/fontawesome-svg-core";
import Footer from "@/components/layout/Footer";

config.autoAddCss = false;

// The shared ticker and public news pages render against the published feed on each request.
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Daily Brief",
  description: "Trusted reporting, thoughtful analysis, and the latest updates from Sri Lanka and around the world.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600;700&family=Great+Vibes&family=Lato:wght@400;500;700&family=Montserrat:wght@400;500;600;700&family=Playfair+Display:wght@400;500;600;700&display=swap" rel="stylesheet" />
        <link href="https://fonts.googleapis.com/css2?family=Glacial+Indifference&display=swap" rel="stylesheet" />
      </head>
      <body className="bg-[#F3F7FC] min-h-screen">
        {children}
        <Footer year={new Date().toLocaleDateString("en-US", { year: "numeric", timeZone: "Asia/Colombo" })} />
      </body>
    </html>
  );
}
