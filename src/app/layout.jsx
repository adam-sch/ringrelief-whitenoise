import { Figtree } from "next/font/google";
import "./globals.css";

// Self-hosted by next/font at build time: the browser never contacts Google.
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });

export const metadata = {
  title: "ringrelief",
  description: "Tinnitus sound mixer",
};

/** Matches the page, so the phone's browser bar blends in. */
export const viewport = {
  themeColor: "#121916",
  colorScheme: "dark",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`h-full antialiased ${figtree.variable}`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
