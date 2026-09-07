import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["passkit-generator", "sharp"],
  images: { remotePatterns: [{ protocol: "https", hostname: "**" }] },

  /**
   * Carpeta de compilación, configurable por variable de entorno.
   *
   * `next build` y `next dev` escriben los dos en `.next`, así que verificar el
   * build de producción mientras el servidor de desarrollo está levantado le
   * rompe los chunks y todas las páginas empiezan a tirar 500 con un
   * "Cannot find module ./vendor-chunks/...". Pasó tres veces antes de que lo
   * arreglara acá.
   *
   * `npm run verificar` compila contra `.next-verify` y deja el desarrollo en
   * paz. Vercel compila en su propio entorno y no ve esta variable, así que el
   * despliegue no cambia en nada.
   */
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
