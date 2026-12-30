import type { Metadata } from "next";

import { AppProviders } from "@/_app";

import "./fonts/geist-mono/geist-mono.css";
import "./fonts/rubik/rubik.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mario",
  description: "Geo data workbench",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="he"
      dir="rtl"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body className="flex min-h-full flex-col">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
