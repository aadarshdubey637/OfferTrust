import type { Metadata } from "next";
import { DM_Serif_Display, IBM_Plex_Mono, Manrope, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

// Manrope for the UI; IBM Plex Mono only for OfferTrust IDs, hashes and key fingerprints.
const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap" });
// DM Serif Display for headings and large figures only.
const serif = DM_Serif_Display({
  variable: "--font-serif-display",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

// Devanagari fallback for the Hindi public pages (Manrope and DM Serif Display have no Devanagari glyphs).
const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "OfferTrust — Trust every offer. Verify every opportunity.", template: "%s · OfferTrust" },
  description:
    "Recruitment verification built on evidence, privacy, and transparency. Verify offers, share compensation with consent, and report fraud.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${serif.variable} ${plexMono.variable} ${devanagari.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
