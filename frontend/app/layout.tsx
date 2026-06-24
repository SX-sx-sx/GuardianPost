import type { Metadata } from "next";
import { Cormorant_Garamond, Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Background } from "@/components/Background";
import { Providers } from "@/components/Providers";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const hero = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-hero",
  display: "swap",
});

export const metadata: Metadata = {
  title: "GuardianPost — bills, messages & scams explained for your family",
  description:
    "Understand bills, notices, and suspicious messages in plain English. Spot scams, track deadlines, alert family, and learn — all in one protection hub.",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icon.svg", type: "image/svg+xml" }],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${hero.variable}`} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <Background />
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
