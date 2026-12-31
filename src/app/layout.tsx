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

const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = process.env.SITE_URL ?? (vercel ? `https://${vercel}` : "http://localhost:3000");
const base = process.env.BASE_PATH ?? "";
const title = "Skal. Energy with the peel on.";
const author = { name: "Yasitha Dulaj", url: "https://ydulaj.com" };
const alt = "An orange Skal can between slices of blood orange";
const description = "An energy drink in six fruit flavours, in cans that wear the skin of their fruit. A concept brand and a scroll film in 3D.";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title,
  description,
  applicationName: "Skal",
  authors: [author],
  creator: author.name,
  // Listed here and not as files in this folder, because Next.js leaves the favicon out when the site lives in a sub-folder.
  icons: {
    icon: [
      { url: `${base}/favicon.ico`, sizes: "48x48", type: "image/x-icon" },
      { url: `${base}/icon.svg`, sizes: "any", type: "image/svg+xml" },
    ],
    apple: { url: `${base}/icons/apple.png`, sizes: "180x180", type: "image/png" },
  },
  alternates: { canonical: `${base}/` },
  openGraph: { title, description, url: `${base}/`, siteName: "Skal", type: "website", locale: "en_GB", images: [{ url: `${base}/og.jpg`, width: 1200, height: 630, type: "image/jpeg", alt }] },
  twitter: { card: "summary_large_image", title, description, images: [{ url: `${base}/og.jpg`, alt }] },
  robots: { index: true, follow: true, "max-image-preview": "large" },
  appleWebApp: { title: "Skal" },
  // Six flavours and 250 ml look like telephone numbers to some phones.
  formatDetection: { telephone: false },
};

/** The same for search engines. There is no price and no shop in it, because nobody can buy Skal. */
const facts = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Skal",
  alternateName: "Skål",
  url: `${site}${base}/`,
  description,
  inLanguage: "en",
  image: `${site}${base}/og.jpg`,
  author: { "@type": "Person", ...author },
};

export const viewport: Viewport = { themeColor: "#8a0f1f", colorScheme: "only light", viewportFit: "cover" };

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
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(facts) }} />
      </body>
    </html>
  );
}
