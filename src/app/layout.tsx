import type { Metadata, Viewport } from "next";
import "@/design/tokens.css";
import "@/design/components.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hideout",
  description: "A hidden-clue deduction game for 3 to 5 friends. Find the creature's hideout on Singapore island, from anywhere.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#1c2822",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta property="og:title" content="Hideout" />
        <meta property="og:image" content="/og.jpg" />
        <meta property="og:image:type" content="image/jpeg" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
      </head>
      <body>{children}</body>
    </html>
  );
}
