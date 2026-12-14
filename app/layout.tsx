import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Schibsted_Grotesk } from "next/font/google";
import { Shell } from "@/components/Shell";
import "./globals.css";

const grotesk = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", weight: ["400", "500", "600", "700", "800"] });
const plex = IBM_Plex_Mono({ subsets: ["latin"], variable: "--font-plex", weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Artwork Control Hub — mock-up",
  description: "Artwork approval, versioning and production release for print and packaging. Interactive mock-up with demo data.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#12151c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${grotesk.variable} ${plex.variable}`}>
      <body className="min-h-dvh bg-plate text-ink antialiased">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
