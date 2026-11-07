// End-to-end smoke check of the key demo flows against a running server.
// Usage: node scripts/e2e-smoke.mjs http://localhost:3000
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "OK " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
};

async function openScenario(id) {
  await page.goto(`${base}/demo/${id}`, { waitUntil: "networkidle" });
  await page.waitForURL((u) => !u.pathname.startsWith("/demo"), { timeout: 15000 });
  await page.waitForLoadState("networkidle");
}

// 1. One offer, two soup kitchens: 100 offered, 90 picked, 50 + 40 confirmed.
await openScenario("oferta-100kg");
await page.getByLabel(/Cantidad retirada/).fill("90");
const splitInputs = page.locator('input[id^="split-"]');
await splitInputs.nth(0).fill("50");
await splitInputs.nth(1).fill("40");
await page.getByRole("button", { name: "Registrar retiro" }).click();
await page.waitForTimeout(400);
check("retiro de 90 kg registrado", (await page.getByText("quedaron en origen").count()) > 0);
const confirmButtons = page.getByRole("button", { name: "Confirmar entrega en destino" });
check("dos entregas directas en camino", (await confirmButtons.count()) === 2, `${await confirmButtons.count()} botones`);
for (let i = 0; i < 2; i++) {
  await page.getByRole("button", { name: "Confirmar entrega en destino" }).first().click();
  await page.getByRole("button", { name: "Confirmar recepción" }).click();
  await page.waitForTimeout(300);
}
const chainText = await page.getByRole("list", { name: "Cadena de cantidades" }).innerText();
check("cadena muestra 100 / 90 / 90 confirmados", /100 kg/.test(chainText) && /90 kg/.test(chainText) && /2 recepción/.test(chainText), chainText.replace(/\s+/g, " ").slice(0, 200));
check("oferta cerrada", (await page.getByText("Cerrada", { exact: true }).count()) > 0);

// 2. Receipt with differences: 380 picked, 370 accepted, lot created.
await openScenario("recepcion");
await page.getByLabel(/Cantidad aceptada/).fill("370");
await page.getByLabel(/Motivo del rechazo/).fill("Paquetes rotos");
await page.getByRole("button", { name: /Registrar recepción y crear lote/ }).click();
await page.waitForURL(/\/deposito\/lotes\//, { timeout: 10000 });
await page.waitForLoadState("networkidle");
const lotText = await page.locator("main").innerText();
check("lote creado con 370 aceptados y 10 rechazados", /370 kg/.test(lotText) && /rechazados 10 kg/.test(lotText), page.url());

// 3. FEFO reservation on the pending order.
await openScenario("reserva-fefo");
await page.getByRole("button", { name: /Reservar 100 l/ }).click();
const fefoInputs = page.locator('input[id^="res-"]');
const firstLot = await fefoInputs.nth(0).inputValue();
check("sugerencia FEFO precargada (primer lote 100)", firstLot === "100", `primer lote: ${firstLot}`);
await fefoInputs.nth(0).fill("500");
await page.getByRole("button", { name: "Confirmar reserva" }).click();
await page.waitForTimeout(300);
check("rechaza reservar por encima de lo disponible o del pedido", (await page.getByRole("alert").count()) > 0);
await fefoInputs.nth(0).fill("100");
await page.getByRole("button", { name: "Confirmar reserva" }).click();
await page.waitForTimeout(400);
check("reserva confirmada: estado Reservado", (await page.getByText("Reservado", { exact: true }).count()) > 0);

// 4. Return review: 6 fit, 2 discarded.
await openScenario("devolucion-revision");
await page.getByLabel(/Apto para reincorporar/).fill("6");
await page.getByRole("button", { name: "Registrar revisión" }).click();
await page.waitForTimeout(400);
const returnsText = await page.locator("main").innerText();
check("devolución revisada: 6 reincorporados, 2 descartados", /6 kg reincorporados/.test(returnsText) && /2 kg descartados/.test(returnsText));

// 5. Role gate: warehouse cannot see history in the side menu.
await openScenario("roles");
check("rol Depósito no ve Historial en el menú", (await page.locator("nav").getByText("Historial de cambios").count()) === 0);

// 6. Partial order: reserve the missing lentils and complete the flow.
await openScenario("entrega-parcial");
await page.getByRole("button", { name: /Reservar 50 kg/ }).click();
await page.getByRole("button", { name: "Confirmar reserva" }).click();
await page.waitForTimeout(300);
await page.getByRole("button", { name: "Preparar despacho" }).click();
await page.getByRole("button", { name: "Despachar", exact: true }).click();
await page.waitForTimeout(300);
await page.getByRole("button", { name: "Marcar en camino" }).first().click();
await page.waitForTimeout(200);
// The warehouse role cannot confirm deliveries; switch to logistics via the header selector.
await page.getByLabel("Rol de la demo").first().selectOption("logistics");
await page.waitForTimeout(300);
await page.getByRole("button", { name: "Confirmar entrega en destino" }).first().click();
await page.getByRole("button", { name: "Confirmar recepción" }).click();
await page.waitForTimeout(400);
check("pedido parcial completado", (await page.getByText("Completado", { exact: true }).count()) > 0);

check("sin errores de página", errors.length === 0, errors.join(" | ").slice(0, 300));
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks OK`);
process.exit(failed.length ? 1 : 0);
