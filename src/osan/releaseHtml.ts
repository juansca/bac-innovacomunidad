import type { Cube } from "./surveyCube";
import { projectRelease } from "./surveyRelease";

export function prepareRelease(cube: Cube, base64: string) {
  const data = projectRelease(cube);
  const template = new TextDecoder("utf-8", { fatal: true }).decode(
    Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)),
  );
  const parts = template.split("__OSAN_RESULTS__");
  if (parts.length !== 2) throw Error("Invalid template");
  // Serialize for an HTML script element. Do not clone the live document.
  const text = JSON.stringify(data, null, 2).replaceAll("<", "\\u003c");
  const file = parts[0] + text + parts[1];
  return { data, file, text };
}
