import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./landing.css";
import "./admin.css";
import { publicEnv } from "@/lib/env";
import { FiltrosDeTinta } from "@/components/tinta";

export const metadata: Metadata = {
  title: publicEnv.brandName,
  description:
    "Tarjetas de fidelidad digitales para comercios. Sin app: se guardan en Google Wallet y Apple Wallet.",
  // El isotipo propio, no la tacita naranja del comercio de prueba que estuvo
  // haciendo de favicon todo este tiempo.
  icons: { icon: "/marca/isotipo.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Sin maximumScale: bloquear el zoom rompe la accesibilidad, y esto lo va a
  // usar gente de todas las edades parada en un mostrador.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf9f7" },
    { media: "(prefers-color-scheme: dark)", color: "#14120f" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR">
      <body>
        {/* Un solo <defs> para toda la página: los filtros de tinta que
            muerden los sellos y los filetes. Unos 700 bytes. */}
        <FiltrosDeTinta />
        {children}
      </body>
    </html>
  );
}
