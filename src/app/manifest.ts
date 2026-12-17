import type { MetadataRoute } from "next";

/** Web app manifest: name and icons used by "Add to Home Screen" / install on Android and desktop. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "World Data Hub",
    short_name: "Data Hub",
    description: "Central global de dados abertos: indicadores de qualquer país em um globo 3D.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0b0c0d",
    theme_color: "#0b0c0d",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
