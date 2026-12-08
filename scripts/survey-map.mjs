// Pack the existing OSAN map for the one-shot, offline survey reader. Never reads data.
import { build } from "vite";
import { readFileSync, readdirSync, writeFileSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

const dest = realpathSync(process.argv[2]);
const out = relative(realpathSync("."), dest);
if (!isAbsolute(out) && out !== ".." && !out.startsWith(".." + sep))
  throw Error("Choose a folder outside the repository.");
const media = ".osan-web/out/_next/static/media/";
const asset = (path, type) => "data:" + type + ";base64," + readFileSync(path).toString("base64");
const font = asset(media + readdirSync(media).find((f) => f.endsWith(".woff2")), "font/woff2");
const bg = asset("public/sierras.webp", "image/webp");
const logos = Object.fromEntries(
  ["osan.svg", "innova.png", "innova-name.png", "banco.png"].map((f) => [
    "/" + f,
    asset("public/" + f, f.endsWith(".svg") ? "image/svg+xml" : "image/png"),
  ]),
);
async function bundle(entry, template = "") {
  const output = await build({
    configFile: false,
    logLevel: "warn",
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
      __REVIEW_TEMPLATE__: JSON.stringify(Buffer.from(template).toString("base64")),
    },
    plugins: [
      {
        name: "offline-logo",
        enforce: "pre",
        resolveId(id) {
          if (id === "next/image") return "\0offline-logo";
        },
        load(id) {
          if (id === "\0offline-logo")
            return (
              'import {createElement} from "react";const logos=' +
              JSON.stringify(logos) +
              ';export default function Image({unoptimized,src,...props}){return createElement("img",{...props,src:logos[src]})}'
            );
        },
      },
    ],
    build: {
      lib: { entry: resolve("src/osan/" + entry + ".tsx"), name: "OSAN", formats: ["iife"] },
      cssCodeSplit: false,
      write: false,
      sourcemap: false,
      minify: true,
    },
  });
  const files = [output].flat().flatMap((o) => o.output);
  const js = files.find((f) => f.type === "chunk").code.replace(/<\/script/gi, "<\\/script");
  const style = files
    .filter((f) => f.fileName.endsWith(".css"))
    .map((f) => f.source)
    .join("\n")
    .replaceAll("/sierras.webp", bg);
  const reset =
    "@font-face{font-family:Source;src:url(" +
    font +
    ");font-weight:100 900}:root{--font-fuente:Source}*{box-sizing:border-box;border:0 solid}body,h1,h2,h3,p{margin:0}img,svg{display:block}button,input,select{color:inherit;font:inherit;background:transparent;padding:0}a{color:inherit;text-decoration:none}dialog:not([open]){display:none}";
  const html =
    '<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OSAN · Mapa KoBo Córdoba</title><link rel="icon" href="' +
    logos["/osan.svg"] +
    '"><style>' +
    reset +
    style +
    '</style></head><body><div id="root">Abriendo el Observatorio…</div>' +
    (template ? "" : '<script id="aggregates" type="application/json">__OSAN_RESULTS__</script>') +
    "<script>" +
    js +
    "</script></body></html>";
  return html;
}
// The separate public entry contains no private transport, authorization token or release control.
const template = await bundle("publicSurveyEntry");
if (template.includes("X-OSAN-Key") || template.includes("Revisar publicación"))
  throw Error("Unexpected private controls");
writeFileSync(resolve(dest, "survey-map.html"), await bundle("surveyEntry", template));
