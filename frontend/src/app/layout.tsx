import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ZAR-OPTIX | IME Gold Bullion Options Quant Platform",
  description:
    "Decision-making, Parity, Risk & Strategy Platform for Iran Mercantile Exchange (IME) Gold Bullion Options",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col selection:bg-amber-500/30 selection:text-amber-200">
        {children}
      </body>
    </html>
  );
}
