import type { Metadata } from "next";
import Observatory from "@/osan/Observatory";
import "./observatory.css";

export const metadata: Metadata = {
  icons: { icon: "/osan.svg" },
  title: { absolute: "OSAN · Observatorio de Seguridad Alimentaria y Nutricional" },
  description:
    "Atlas de Córdoba con datos y ubicaciones simulados. Explorá nutrición infantil, hogares y entorno comunitario en cuatro cortes.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <Observatory />;
}
