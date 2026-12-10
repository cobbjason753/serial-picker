import type { Metadata } from "next";
import { config } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: `Choose your serial number · ${config.brandName}`,
  description: "Choose the serial number engraved on the back of your watch.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <span className="brand">{config.brandName}</span>
        </header>
        {children}
      </body>
    </html>
  );
}
