import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // AppShell n'affiche les pages qu'après le montage côté client (dates/fuseau de l'appareil) :
    // la validation « instant navigation » ne peut pas les rendre au prérendu. On ne valide
    // que les segments qui exportent explicitement `instant`.
    instantInsights: { validationLevel: "manual-warning" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
