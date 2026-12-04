import type { Metadata, Viewport } from "next";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource/nosifer/400.css";
import "@fontsource/creepster/400.css";
import "@fontsource/dancing-script/400.css";
import "@fontsource/playfair-display/400.css";
import "@fontsource/playfair-display/700.css";
import "@fontsource/im-fell-english/400.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wish & Dread",
  description: "A little wish. A little terror. Seal a personal greeting for any celebration.",
  openGraph: {
    title: "Wish & Dread",
    description: "A little wish. A little terror.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#140b0a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Browser translation and extensions (Brave, Google Translate) add attributes to <html> and <body> before
    // React loads; this silences only that one-level attribute mismatch, not mismatches deeper in the page.
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
