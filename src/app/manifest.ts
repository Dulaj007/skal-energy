import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const base = process.env.BASE_PATH ?? "";

/** Name and icons for people who put the site on their home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Skal. Energy with the peel on.",
    short_name: "Skal",
    description: "An energy drink in six fruit flavours, in cans that wear the skin of their fruit.",
    id: `${base}/`,
    start_url: `${base}/`,
    scope: `${base}/`,
    display: "standalone",
    background_color: "#8a0f1f",
    theme_color: "#8a0f1f",
    lang: "en",
    categories: ["food", "lifestyle"],
    icons: [
      { src: `${base}/icons/192.png`, sizes: "192x192", type: "image/png" },
      { src: `${base}/icons/512.png`, sizes: "512x512", type: "image/png" },
      { src: `${base}/icons/maskable.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
