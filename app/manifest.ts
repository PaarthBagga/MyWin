import type { MetadataRoute } from "next";

// Lets the app be installed to the home screen and open full screen
// (design decision 11).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MyWin",
    short_name: "MyWin",
    description: "Log your wins in seconds.",
    start_url: "/",
    display: "standalone",
    background_color: "#efe6dd",
    theme_color: "#efe6dd",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
