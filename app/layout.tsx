import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

// Geist ships its font files in the npm package, so builds never depend on
// reaching Google Fonts.

export const metadata: Metadata = {
  title: "MyWin",
  description: "Log your wins in seconds, by typing or by talking to Siri.",
  appleWebApp: { capable: true, title: "MyWin", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#efe6dd" },
    { media: "(prefers-color-scheme: dark)", color: "#231f20" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
