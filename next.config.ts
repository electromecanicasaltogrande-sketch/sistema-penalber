import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Versión con la que se armó esta copia de la app (para detectar actualizaciones)
  env: {
    NEXT_PUBLIC_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.VERCEL_DEPLOYMENT_ID ?? "dev",
  },
};

export default nextConfig;
