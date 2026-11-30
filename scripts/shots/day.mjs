// Prints do dia a dia com mapa real (rodado no GitHub Actions, que tem internet).
import { chromium } from "playwright";
const BASE = "http://localhost:3100", OUT = "shots";
const PATH = [[-51.93566,-23.42690],[-51.93502,-23.42635],[-51.93420,-23.42575],[-51.93347,-23.42513],[-51.93272,-23.42458],[-51.93205,-23.42396],[-51.93125,-23.42340],[-51.93054,-23.42281],[-51.92980,-23.42218],[-51.92915,-23.42154],[-51.92850,-23.42083],[-51.92776,-23.42018]];
const END = PATH.at(-1);
const now = new Date().toISOString();
const order = (o) => ({ number: 1042, status: "on_route", destination: "Rua das Flores, 120 - Zona 7, Maringá", destination_latitude: END[1], destination_longitude: END[0],
  customer_ready: false, created_at: now, delivered_at: null, customer_name: "Ana Souza", total_amount: 58.9, cashback_used: 0, cashback_earned: 0,
  courier_name: "Lucas", establishment_name: "Burguer da Praça", logo_url: null, brand_color: null, customer_message: null, theme: null, establishment_phone: "44999990000",
  slug: null, menu_enabled: false, cashback_percent: 0, establishment_latitude: PATH[0][1], establishment_longitude: PATH[0][0], cashback_potential: 0,
  latitude: PATH[6][1], longitude: PATH[6][0], recorded_at: now, distance_m: 640, delivery_code: null, code_verified: false, ...o });
const b = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
async function page(vp = { width: 390, height: 844 }) {
  const p = await b.newPage({ viewport: vp, deviceScaleFactor: 3 });
  p.on("console", m => { if (m.type() === "error") console.log("console:", m.text().slice(0, 200)); });
  await p.route("**/api/maps/config", r => r.fulfill({ json: { mapboxReady: true, publicToken: null } }));
  await p.route("**/api/maps/route", r => r.fulfill({ json: { minutes: 4, distanceKm: 0.7, points: PATH.slice(6) } }));
  return p;
}
const settle = (p, ms = 9000) => p.waitForTimeout(ms);

let p = await page();
await p.route("**/api/tracking/**", r => r.fulfill({ json: { order: order({}), updates: [{ status: "preparing", created_at: now }, { status: "on_route", created_at: now }] } }));
await p.goto(BASE + "/acompanhar/demo", { waitUntil: "load", timeout: 120000 }); await settle(p);
await p.screenshot({ path: `${OUT}/1-cliente-a-caminho.png` });
await p.close();

p = await page();
await p.route("**/api/tracking/**", r => r.fulfill({ json: { order: order({ status: "arrived", latitude: END[1] - 0.00012, longitude: END[0] - 0.00015, distance_m: 20, delivery_code: "4827" }), updates: [{ status: "arrived", created_at: now }] } }));
await p.goto(BASE + "/acompanhar/demo", { waitUntil: "load", timeout: 120000 }); await settle(p, 4000);
await p.screenshot({ path: `${OUT}/2-cliente-chegou.png` });
await p.close();

p = await page();
await p.goto(BASE + "/dev-map", { waitUntil: "load", timeout: 120000 }); await settle(p);
await p.screenshot({ path: `${OUT}/3-painel-frota.png` });
const roads = await p.evaluate(() => window.__roads || []);
(await import("node:fs")).writeFileSync(`${OUT}/roads.json`, JSON.stringify(roads));
await p.close();

p = await page({ width: 1440, height: 900 });
await p.goto(BASE + "/", { waitUntil: "load", timeout: 120000 });
await p.locator("#seguranca").scrollIntoViewIfNeeded(); await settle(p, 7000);
await p.locator("#seguranca").screenshot({ path: `${OUT}/4-home-computador.png` });
await p.close();
p = await page();
await p.goto(BASE + "/", { waitUntil: "load", timeout: 120000 });
await p.locator(".lp-secure-phones").scrollIntoViewIfNeeded(); await settle(p, 7000);
await p.locator(".lp-secure-phones").screenshot({ path: `${OUT}/5-home-celular.png` });
await b.close();
