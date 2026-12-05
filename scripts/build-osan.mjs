// Build only the synthetic browser demo. Deploy the contents of .osan-web/out.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, renameSync, rmSync, writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const build = join(root, ".osan-web");
const output = join(build, "out");
const sources = [
  "AtlasLayers.tsx", "atlasLayers.module.css", "AtlasCategories.tsx", "atlasCategories.module.css", "categoryFilter.ts",
  "AtlasTimeline.tsx", "atlasTime.ts", "AtlasAudience.tsx", "atlasTime.module.css", "atlasMeasurements.ts",
  "AtlasModel.tsx", "atlasModel.module.css", "atlasPredict.ts", "atlasBooster.json", "atlasCross.module.css", "crossData.ts",
  "Atlas.tsx", "AtlasPanels.tsx", "AtlasDetails.tsx", "AtlasCross.tsx", "AtlasMap.tsx", "AtlasChildren.tsx",
  "atlas.module.css", "atlasMap.module.css", "atlasChildren.module.css", "mapProviders.ts", "mapGroups.ts",
  "atlasData.ts", "atlasSchema.ts", "atlasFixture.ts", "atlasView.ts",
  "analysis.ts", "browser.ts", "commands.ts", "dictionary.json", "Icon.tsx",
  "Matrix.tsx", "mode.ts", "model.ts", "Observatory.tsx", "Panels.tsx",
  "Quality.tsx", "quality.module.css", "Records.tsx", "records.module.css",
  "seed.json", "SiteMap.tsx",
];

const assets = new Map([
  ["osan.svg","94e1333684df30d37c019819ed3b054bd35a4a22ac6c6660de08529f53ffaf0f"],
  ["sierras.webp","1bbe0f172b0d61a0bdb084501af8f6b53b1089e7203812e07682834aff82ddd6"],
  ["banco.png","070d76c94bb36bb889c389d648b709336956d4dab5b2f26f33d8e962538065e8"],
  ["innova.png","ebe131995d62ff0f44fa19daa8eeae0a4a01a0fa34125dec5eff85ab79655fa1"],
  ["innova-name.png","b70cb1917445d8caba6577938c685c804189601d3fbc50ce0e533ed428a33f7e"],
]);

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function layout(app) {
  // Reuse only the known Latin Source Sans 3 file. Clean builds use next/font.
  const media = join(root, ".next/static/media");
  const localFont = existsSync(media) && readdirSync(media).find(file =>
    file.endsWith(".woff2") &&
    sha256(readFileSync(join(media, file))) === "587435ca9d90732b8c1ce4958222c6ad3ade2b875500188e1d318efbcb61f4c5");
  if (localFont) copyFileSync(join(media, localFont), join(app, "source-sans.woff2"));
  const font = localFont
    ? `import localFont from "next/font/local";
       const font = localFont({src:"./source-sans.woff2", weight:"400 700", variable:"--font-fuente"});`
    : `import { Source_Sans_3 } from "next/font/google";
       const font = Source_Sans_3({subsets:["latin"], weight:["400","600","700"], variable:"--font-fuente"});`;
  writeFileSync(join(app, "layout.tsx"), `
import "./base.css";
${font}
export const viewport = {width:"device-width", initialScale:1, themeColor:"#133a42"};
export default function RootLayout({children}: {children: React.ReactNode}) {
  return <html lang="es-AR" className={font.variable}><body>{children}</body></html>;
}
`);
  writeFileSync(join(app, "base.css"), `
@import "tailwindcss/preflight.css";
body { font-family: var(--font-fuente), sans-serif; -webkit-font-smoothing: antialiased; }
.sr-only:not(:focus) {
  position: absolute; width: 1px; height: 1px; overflow: hidden;
  clip-path: inset(50%); white-space: nowrap;
}
@media (prefers-reduced-motion: reduce) {
  * { transition: none !important; animation: none !important; scroll-behavior: auto !important; }
}
`);
}

function prepare(project) {
  const app = join(project, "src/app");
  const osan = join(project, "src/osan");
  mkdirSync(app, {recursive: true});
  mkdirSync(osan, {recursive: true});
  mkdirSync(join(project, "public"));
  for (const name of assets.keys()) copyFileSync(join(root, "public", name), join(project, "public", name));
  copyFileSync(join(root, "tsconfig.json"), join(project, "tsconfig.json"));
  for (const name of sources) copyFileSync(join(root, "src/osan", name), join(osan, name));
  const seed = readFileSync(join(osan, "seed.json"), "utf8").replaceAll("\r\n", "\n");
  if (sha256(seed) !== "7a66a4fde4c7cd63cd235e3038d3fdbb5b16ec2348caa94a82fb56aed51da96a") {
    throw new Error("Expected the original synthetic OSAN v2 fixture.");
  }
  for (const name of ["page.tsx", "observatory.css"]) {
    copyFileSync(join(root, "src/app/observatorio", name), join(app, name));
  }
  layout(app);
  writeFileSync(join(project, "next.config.mjs"), `
export default {
  output: "export",
  productionBrowserSourceMaps: false,
  env: { NEXT_PUBLIC_OSAN_WEB: "1" },
  turbopack: { root: ${JSON.stringify(root)} },
};
`);
}

function verify(directory) {
  const html = readFileSync(join(directory, "index.html"), "utf8");
  if (!html.includes("Observatorio de Seguridad Alimentaria")) throw new Error("Unexpected home page.");
  const files = readdirSync(directory, {recursive: true});
  const errors = [];
  for (const relative of files) {
    const file = join(directory, relative);
    const stat = lstatSync(file);
    const path = relative.replaceAll("\\", "/");
    if (stat.isDirectory()) continue;
    if (assets.has(path) && stat.isFile() && sha256(readFileSync(file)) === assets.get(path)) continue;
    if (!stat.isFile() || !/^(?:(?:index|404|_not-found)\.(?:html|txt)|(?:_not-found\/)?__next\.[\w.\-/]+\.txt|_next\/static\/[\w.\-/]+\.(?:js|css|woff2))$/.test(path)) {
      errors.push(`Unexpected file in static export: ${path}`);
      continue;
    }
    if (path.endsWith(".woff2")) continue;
    const text = readFileSync(file, "utf8");
    const local = /node:sqlite|\.osan-data|\/api\/osan|sourceMappingURL=data:/i;
    const crm = /["']\/(?:crm|mapa|agenda|tablero|historial|casos|demo|proximas-etapas|organizaciones|deposito|oferentes|ofertas|pedidos|importacion)\b/i;
    const secrets = /-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----|\b(?:github_pat_|gh[pousr]_|vc[pioa]_|AKIA|prj_|team_)[\w-]{16,}|eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]+/;
    if (local.test(text) || crm.test(text) || secrets.test(text)) {
      errors.push(`Local-only content in static export: ${path}`);
    }
  }
  if (errors.length) throw new Error(errors.join("\n"));
}

mkdirSync(build, {recursive: true});
if (realpathSync(build) !== build) throw new Error("Unexpected build directory.");
const project = mkdtempSync(join(build, "build-"));
try {
  prepare(project);
  execFileSync(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "build"], {
    cwd: project, stdio: "inherit",
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", NEXT_PUBLIC_OSAN_WEB: "1" },
  });
  const generated = join(project, "out");
  verify(generated);
  const previous = join(build, "previous");
  if (existsSync(previous)) throw new Error("A previous build was interrupted. Check .osan-web/previous.");
  if (existsSync(output)) {
    if (realpathSync(output) !== output) throw new Error("Unexpected output directory.");
    verify(output);
    renameSync(output, previous);
  }
  try {
    renameSync(generated, output);
  } catch (error) {
    if (existsSync(previous)) renameSync(previous, output);
    throw error;
  }
  if (existsSync(previous)) renameSync(previous, join(project, "previous"));
  console.log("Static Observatorio ready at .osan-web/out");
} finally {
  if (realpathSync(project) === resolve(project)) rmSync(project, { recursive: true, force: true });
}
