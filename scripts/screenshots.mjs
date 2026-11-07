// Screenshot helper: node shots.mjs <baseUrl> <outDir> <path1> [path2...]
// Takes desktop (1280x800) and phone (375x812) screenshots and prints console errors.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const [base, outDir, ...paths] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
for (const [label, viewport] of [
  ["desktop", { width: 1280, height: 800 }],
  ["phone", { width: 375, height: 812 }],
]) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  for (const p of paths) {
    await page.goto(base + p, { waitUntil: "networkidle" });
    await page.waitForTimeout(600);
    const name = p.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "home";
    await page.screenshot({ path: `${outDir}/${name}-${label}.png`, fullPage: process.env.FULLPAGE !== "0" });
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    console.log(`${label} ${p} -> ${name}-${label}.png scrollWidth=${scrollWidth} viewport=${viewport.width}${scrollWidth > viewport.width ? " HORIZONTAL OVERFLOW" : ""}`);
  }
  if (errors.length) console.log(`${label} console errors:\n  ${[...new Set(errors)].join("\n  ")}`);
  await ctx.close();
}
await browser.close();
