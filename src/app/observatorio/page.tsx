import type { Metadata } from "next";
import Observatory from "@/osan/Observatory";
import "./observatory.css";

export const metadata: Metadata = {
  title: { absolute: "OSAN · Observatorio de Seguridad Alimentaria y Nutricional" },
  description:
    "Demo con datos ficticios del Banco de Alimentos Córdoba y Fundación InnovaComunidad. Seguimiento de niños, hogares y comedores.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <Observatory />;
}
