import type { Metadata, Viewport } from "next";
import { Source_Sans_3 } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { StateProvider } from "@/state/provider";
import { Shell } from "@/components/Shell";

const font = Source_Sans_3({ variable: "--font-fuente", subsets: ["latin"], weight: ["400", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "Plataforma de gestión · Banco de Alimentos Córdoba (prototipo)", template: "%s · BAC prototipo" },
  description: "Prototipo navegable de la plataforma de gestión propuesta por Fundación InnovaComunidad para el Banco de Alimentos Córdoba. Datos simulados.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1f4e45" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`${font.variable} h-full antialiased`}>
      <body className="min-h-full">
        <StateProvider>
          <Shell>{children}</Shell>
        </StateProvider>
      </body>
    </html>
  );
}
