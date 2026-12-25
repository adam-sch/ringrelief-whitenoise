import { Figtree } from "next/font/google";
import "./globals.css";
import { ThemeHead } from "@/features/theme/ThemeHead";
import { DEFAULT_THEME } from "@/themes/list";

// Self-hosted by next/font at build time: the browser never contacts Google.
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });

export const metadata = {
  title: "ringrelief",
  description: "Tinnitus sound mixer",
};

/** The color of the phone's browser bar follows the theme (ThemeHead). */
export const viewport = {
  colorScheme: "dark",
};

export default function RootLayout({ children }) {
  return (
    // The head script changes the attribute before React looks at the page.
    <html
      lang="en"
      data-theme={DEFAULT_THEME.id}
      className={`h-full antialiased ${figtree.variable}`}
      suppressHydrationWarning
    >
      <head>
        <ThemeHead />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
