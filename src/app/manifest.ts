import type { MetadataRoute } from "next";

// Permite instalar el sistema como app (PC, Android, iPhone/iPad) desde el navegador.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Electrotécnica Peñalber",
    short_name: "Peñalber",
    description: "Sistema de gestión de Electrotécnica Peñalber",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#f2eee4",
    lang: "es-AR",
    icons: [
      { src: "/icons/ep-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/ep-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/ep-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
