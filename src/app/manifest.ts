import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fina — mes finances",
    short_name: "Fina",
    description: "Dépenses par catégorie, souhaits d'achat, bilans et prévisions avec Gemini.",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f2f5f1",
    theme_color: "#1f5c45",
    categories: ["finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Bilan du mois", url: "/assistant#bilan", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Mes souhaits", url: "/souhaits", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
