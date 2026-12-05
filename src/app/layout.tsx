import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Orbitron, Press_Start_2P } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const inter = Inter({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const orbitron = Orbitron({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "700", "800", "900"],
});

const pressStart2P = Press_Start_2P({
  variable: "--font-arcade",
  subsets: ["latin"],
  weight: ["400"],
});

export const metadata: Metadata = {
  title: "Saurav Sharma | Game Developer Portfolio",
  description:
    "Aspiring game developer with 1.5+ years of experience in Unity and 7 months in Unreal Engine. Explore Saurav Sharma's interactive synthwave arcade portfolio or Classic View.",
  keywords: [
    "game developer",
    "Unity",
    "Unreal Engine",
    "C#",
    "portfolio",
    "Saurav Sharma",
  ],
  authors: [{ name: "Saurav Sharma" }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} ${orbitron.variable} ${pressStart2P.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
