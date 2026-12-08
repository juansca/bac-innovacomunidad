import type { Metadata } from "next";
import { Bases } from "@/osan/BasesView";

export const metadata: Metadata = {
  icons: { icon: "/osan.svg" },
  title: { absolute: "OSAN · Bases del estudio" },
  robots: { index: false, follow: false },
};

// The page carries no data. The API asks for a session and a role on every request.
export default function Page() {
  return <Bases />;
}
