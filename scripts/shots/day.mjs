// Prints do dia a dia com mapa real (rodado no GitHub Actions, que tem internet).
import { chromium } from "playwright";
const BASE = "http://localhost:3100", OUT = "shots";
const PATH = [[-51.925743,-23.423243],[-51.92754,-23.422618],[-51.928269,-23.422338],[-51.92916,-23.422121],[-51.9296,-23.422042],[-51.930136,-23.421978],[-51.93086,-23.421969]];
const END = PATH.at(-1);
const now = new Date().toISOString();
const order = (o) => ({ number: 1042, status: "on_route", destination: "Rua das Flores, 120 - Zona 7, Maringá", destination_latitude: END[1], destination_longitude: END[0],
  customer_ready: false, created_at: now, delivered_at: null, customer_name: "Ana Souza", total_amount: 58.9, cashback_used: 0, cashback_earned: 0,
  courier_name: "Lucas", establishment_name: "Burguer da Praça", logo_url: null, brand_color: null, customer_message: null, theme: null, establishment_phone: "44999990000",
  slug: null, menu_enabled: false, cashback_percent: 0, establishment_latitude: PATH[0][1], establishment_longitude: PATH[0][0], cashback_potential: 0,
  latitude: PATH[2][1], longitude: PATH[2][0], recorded_at: now, distance_m: 330, delivery_code: null, code_verified: false, ...o });
const b = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
async function page(vp = { width: 390, height: 844 }) {
  const p = await b.newPage({ viewport: vp, deviceScaleFactor: 3 });
  p.on("console", m => { if (m.type() === "error") console.log("console:", m.text().slice(0, 200)); });
  await p.route("**/api/maps/config", r => r.fulfill({ json: { mapboxReady: true, publicToken: null } }));
  await p.route("**/api/maps/route", r => r.fulfill({ json: { minutes: 2, distanceKm: 0.3, points: PATH.slice(2) } }));
  return p;
}
const settle = (p, ms = 9000) => p.waitForTimeout(ms);

let p = await page();
await p.route("**/api/tracking/**", r => r.fulfill({ json: { order: order({}), updates: [{ status: "preparing", created_at: now }, { status: "on_route", created_at: now }] } }));
await p.goto(BASE + "/acompanhar/demo", { waitUntil: "load", timeout: 120000 }); await settle(p);
await p.screenshot({ path: `${OUT}/1-cliente-a-caminho.png` });
await p.close();

p = await page();
await p.route("**/api/tracking/**", r => r.fulfill({ json: { order: order({ status: "arrived", latitude: -23.42198, longitude: -51.93060, distance_m: 20, delivery_code: "4827" }), updates: [{ status: "arrived", created_at: now }] } }));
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
