import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./globals.css";

const display = localFont({
  src: "../fonts/Anybody.woff2",
  weight: "100 900",
  variable: "--display",
  declarations: [{ prop: "font-stretch", value: "50% 150%" }],
  fallback: ["Arial Black", "sans-serif"],
});
const text = localFont({ src: "../fonts/FamiljenGrotesk.woff2", weight: "400 700", variable: "--text", fallback: ["Helvetica Neue", "Arial", "sans-serif"] });

const site = process.env.SITE_URL ?? "http://localhost:3000";
const base = process.env.BASE_PATH ?? "";
const title = "Skal. Energy with the peel on.";
const description = "An energy drink in six fruit flavours, in cans that wear the skin of their fruit. A concept brand and a scroll film in 3D.";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title,
  description,
  alternates: { canonical: `${base}/` },
  openGraph: { title, description, url: `${base}/`, siteName: "Skal", type: "website", images: [{ url: `${base}/og.jpg`, width: 1200, height: 630, alt: "An orange Skal can between slices of blood orange" }] },
  twitter: { card: "summary_large_image", title, description, images: [`${base}/og.jpg`] },
};

export const viewport: Viewport = { themeColor: "#8a0f1f", viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`} suppressHydrationWarning>
      <head>
        {/* Runs before the first paint, so that only visitors without JavaScript get the still pictures. */}
        <script dangerouslySetInnerHTML={{ __html: 'document.documentElement.dataset.stage="loading"' }} />
      </head>
      <body>
        <a className="skip" href="#flavours">
          Skip to the flavours
        </a>
        {children}
      </body>
    </html>
  );
}
