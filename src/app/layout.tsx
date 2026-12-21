import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import AppInstalable from "@/components/shell/AppInstalable";

// Tipografías guardadas en el proyecto (src/fonts): si se bajan de Google al publicar y Google no responde, el deploy falla.
const spaceGrotesk = localFont({ src: "../fonts/space-grotesk.woff2", weight: "300 700", variable: "--font-display" });
const inter = localFont({ src: "../fonts/inter.woff2", weight: "100 900", variable: "--font-sans" });
const jetbrainsMono = localFont({ src: "../fonts/jetbrains-mono.woff2", weight: "100 800", variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Electrotécnica Peñalber — Sistema de Gestión",
  description: "Sistema de gestión interno de Electrotécnica Peñalber",
  applicationName: "Peñalber",
  appleWebApp: { capable: true, title: "Peñalber", statusBarStyle: "default" },
  icons: { apple: "/icons/ep-apple-180.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f2eee4",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-bg text-ink font-sans">
        {children}
        <AppInstalable />
      </body>
    </html>
  );
}
