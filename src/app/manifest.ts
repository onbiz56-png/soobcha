import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Сообща — совместные закупки",
    short_name: "Сообща",
    description: "Совместные закупки: покупать вместе — выгоднее",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F5F7",
    theme_color: "#007AFF",
    lang: "ru",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
