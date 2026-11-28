import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BreatheTogether AI",
    short_name: "BreatheTogether",
    description:
      "Live air quality & fog intelligence, safer routes, verified community coordination, and grounded Breathe AI guidance.",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f8f5",
    theme_color: "#14532d",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
