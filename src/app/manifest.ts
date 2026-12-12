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
    background_color: "#f2eee4",
    theme_color: "#f2eee4",
    lang: "es-AR",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
