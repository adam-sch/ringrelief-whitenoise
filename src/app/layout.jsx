import { Fraunces, Inter } from "next/font/google";
import "./globals.css";

// Self-hosted by next/font at build time: the browser never contacts Google.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });

export const metadata = {
  title: "ringrelief",
  description: "Tinnitus sound mixer",
};

/** Matches the page, so the phone's browser bar blends in. */
export const viewport = {
  themeColor: "#161c18",
  colorScheme: "dark",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`h-full antialiased ${inter.variable} ${fraunces.variable}`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
