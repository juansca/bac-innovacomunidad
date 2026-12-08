"use client";

import { useEffect } from "react";

// The study bases are a section of the Observatorio. Old addresses and access links land there.
export default function Page() {
  useEffect(() => location.replace("/observatorio" + (location.hash || "#bases")), []);
  return null;
}
