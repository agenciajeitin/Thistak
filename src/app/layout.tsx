import React from "react";
import type { Metadata } from "next";
import {
  Barlow_Condensed,
  Caveat,
  JetBrains_Mono,
  Montserrat,
  Playfair_Display,
  Plus_Jakarta_Sans,
  Poppins
} from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-poppins",
  display: "swap"
});

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["200", "300", "400", "500", "600", "700", "800"],
  variable: "--font-montserrat",
  display: "swap"
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap"
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-playfair",
  display: "swap"
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap"
});

const caveat = Caveat({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-caveat",
  display: "swap"
});

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-clock-condensed",
  display: "swap"
});

export const metadata: Metadata = {
  title:
    process.env.NEXT_PUBLIC_THISTAK_ENV === "test"
      ? "[TESTE] thistakOS®"
      : "thistakOS®",
  description: "Workspace modular estilo OS com quadro infinito, janelas flutuantes e persistência automática."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const fontVars = [
    poppins.variable,
    montserrat.variable,
    jakarta.variable,
    playfair.variable,
    jetbrains.variable,
    caveat.variable,
    barlowCondensed.variable
  ].join(" ");

  return (
    <html lang="pt-BR" className={fontVars}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
