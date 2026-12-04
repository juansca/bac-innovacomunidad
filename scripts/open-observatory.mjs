import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

const url = "http://127.0.0.1:3107/observatorio";

async function ready() {
  const response = await fetch(url, { signal: AbortSignal.timeout(2000), redirect: "error" }).catch(() => null);
  if (!response) return false;
  if (!response.ok || !(await response.text()).includes("OSAN · Observatorio")) {
    throw new Error("El puerto 3107 está ocupado por otro servicio.");
  }
  return true;
}

async function main() {
  if (Number(process.versions.node.split(".")[0]) < 24) throw new Error("Se necesita Node.js 24.");
  if (!(await ready())) {
    if (!existsSync(".next/BUILD_ID")) throw new Error("Primero compilá la aplicación local con npm run build.");
    const service = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3107"], {
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", OSAN_LOCAL_DEMO: "1", OSAN_DEMO_TEST: "0" },
      stdio: "inherit",
      windowsHide: true,
    });
    let attempts = 0;
    while (!(await ready())) {
      if (++attempts > 40 || service.exitCode !== null) {
        service.kill();
        throw new Error("No se pudo iniciar la demo local.");
      }
      await wait(400);
    }
    console.log("Dejá esta ventana abierta mientras usás la demo. Para detenerla, presioná Ctrl+C.");
  }
  console.log(url);
  if (process.platform === "win32" && !process.argv.includes("--no-browser")) {
    spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], { windowsHide: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
