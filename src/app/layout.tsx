import type { Metadata } from "next";
import "@fontsource/arimo/400.css";
import "@fontsource/arimo/700.css";
import "@fontsource/vt323/400.css";
import "@fontsource/share-tech-mono/400.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "SSRP Creator by Redmont MC",
  applicationName: "SSRP Creator by Redmont MC",
  description: "Client-side editor that composes GTA SA-MP and GTA V roleplay chatlogs onto screenshots. Nothing is uploaded.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
