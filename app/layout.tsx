import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Martian_Mono } from "next/font/google";
import { BASE } from "@/lib/base";
import "./globals.css";

const martian = Martian_Mono({
  variable: "--font-martian",
  subsets: ["latin"],
});

const instrument = Instrument_Sans({
  variable: "--font-instrument",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CuboTimer",
  description:
    "Timer de cubo de 2x2 a 7x7: scramble, caras, ao5, ao12 y ao100. Anda sin internet.",
  manifest: `${BASE}/manifest.webmanifest`,
  icons: { icon: `${BASE}/icon.svg`, apple: `${BASE}/icon-192.png` },
  appleWebApp: {
    capable: true,
    title: "CuboTimer",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#0d0d0f",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      data-theme="oscuro"
      className={`${martian.variable} ${instrument.variable} h-full antialiased`}
    >
      <body className="h-full">{children}</body>
    </html>
  );
}
